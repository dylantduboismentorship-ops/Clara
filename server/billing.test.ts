import Stripe from 'stripe'
import { describe, expect, it } from 'vitest'
import {
  BillingError,
  handleEvent,
  openPortal,
  startCheckout,
  stateOf,
  type BillingProfile,
  type BillingStore,
  type StripeLike,
  type SubscriptionState,
} from './billing'

const PRICES = { individual: 'price_ind', family: 'price_fam' }
const U = 'user-1'
const DAY = 86400

function sub(over: Partial<{ id: string; status: string; price: string; customer: string; cancel_at: number | null; cancel_at_period_end: boolean; user_id: string }> = {}) {
  const o = { id: 'sub_1', status: 'active', price: 'price_ind', customer: 'cus_1', cancel_at: null, cancel_at_period_end: false, user_id: U, ...over }
  return {
    id: o.id,
    status: o.status,
    customer: o.customer,
    cancel_at: o.cancel_at,
    cancel_at_period_end: o.cancel_at_period_end,
    metadata: o.user_id ? { user_id: o.user_id } : {},
    items: { data: [{ price: { id: o.price }, current_period_end: 1_800_000_000 }] },
  } as unknown as Stripe.Subscription
}

function fakeStripe(subs: Record<string, Stripe.Subscription> = {}) {
  const calls: { kind: string; params: unknown }[] = []
  const stripe: StripeLike = {
    checkout: {
      sessions: { create: (async (params: unknown) => (calls.push({ kind: 'checkout', params }), { url: 'https://checkout.stripe.com/c/test' })) as never },
    },
    billingPortal: {
      sessions: { create: (async (params: unknown) => (calls.push({ kind: 'portal', params }), { url: 'https://billing.stripe.com/p/test' })) as never },
    },
    subscriptions: { retrieve: (async (id: string) => subs[id]) as never },
  }
  return { stripe, calls }
}

function memoryStore(start: Partial<BillingProfile> = {}) {
  const p: BillingProfile & Partial<Omit<SubscriptionState, "plan" | "stripe_subscription_id">> = { plan: 'free', stripe_customer_id: null, stripe_subscription_id: null, ...start }
  const store: BillingStore = {
    profile: async (id) => (id === U ? { ...p } : null),
    userForCustomer: async (c) => (p.stripe_customer_id === c ? U : null),
    setCustomer: async (_u, c) => void (p.stripe_customer_id = c),
    saveSubscription: async (_u, s) => void Object.assign(p, s),
  }
  return { store, p }
}

const event = (type: string, object: unknown) => ({ id: 'evt_1', type, data: { object } }) as unknown as Stripe.Event

describe('checkout', () => {
  it("sends a new person to Stripe's checkout for the plan they picked, tagged with who they are", async () => {
    const { stripe, calls } = fakeStripe()
    const url = await startCheckout(stripe, memoryStore().store, PRICES, { userId: U, email: 'a@example.test' }, 'family', 'https://clara.test')
    expect(url).toBe('https://checkout.stripe.com/c/test')
    expect(calls[0].params).toEqual({
      mode: 'subscription',
      line_items: [{ price: 'price_fam', quantity: 1 }],
      client_reference_id: U,
      customer_email: 'a@example.test',
      metadata: { user_id: U },
      subscription_data: { metadata: { user_id: U } },
      allow_promotion_codes: true,
      success_url: 'https://clara.test/#/plan?checkout=done',
      cancel_url: 'https://clara.test/#pricing',
    })
  })

  it('reuses the Stripe customer for someone coming back, and refuses a second subscription', async () => {
    const { stripe, calls } = fakeStripe()
    await startCheckout(stripe, memoryStore({ stripe_customer_id: 'cus_9' }).store, PRICES, { userId: U, email: 'a@example.test' }, 'individual', 'https://x')
    expect(calls[0].params).toMatchObject({ customer: 'cus_9' })
    expect(calls[0].params).not.toHaveProperty('customer_email')

    await expect(startCheckout(stripe, memoryStore({ plan: 'individual' }).store, PRICES, { userId: U, email: null }, 'family', 'https://x')).rejects.toMatchObject({ code: 'already_paid' })
    await expect(startCheckout(stripe, memoryStore().store, PRICES, { userId: U, email: null }, 'platinum', 'https://x')).rejects.toBeInstanceOf(BillingError)
  })

  it('opens the billing portal only for someone with a Stripe customer', async () => {
    const { stripe, calls } = fakeStripe()
    expect(await openPortal(stripe, memoryStore({ stripe_customer_id: 'cus_1' }).store, U, 'https://x')).toBe('https://billing.stripe.com/p/test')
    expect(calls[0].params).toEqual({ customer: 'cus_1', return_url: 'https://x/#/plan' })
    await expect(openPortal(stripe, memoryStore().store, U, 'https://x')).rejects.toMatchObject({ code: 'no_customer' })
  })
})

describe('what a subscription means for the plan', () => {
  it('maps the price to the plan, and keeps access while paying or retrying a failed card', () => {
    expect(stateOf(sub(), PRICES)).toEqual({
      plan: 'individual',
      stripe_subscription_id: 'sub_1',
      subscription_status: 'active',
      plan_renews_at: new Date(1_800_000_000 * 1000).toISOString(),
      plan_cancels: false,
    })
    expect(stateOf(sub({ price: 'price_fam', status: 'trialing' }), PRICES).plan).toBe('family')
    expect(stateOf(sub({ status: 'past_due' }), PRICES).plan).toBe('individual')
    for (const status of ['canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused']) {
      expect(stateOf(sub({ status }), PRICES).plan).toBe('free')
    }
    expect(stateOf(sub({ price: 'price_someone_elses' }), PRICES).plan).toBe('free')
  })

  it('shows the end date when someone cancels', () => {
    const s = stateOf(sub({ cancel_at_period_end: true, cancel_at: 1_800_000_000 + DAY }), PRICES)
    expect(s).toMatchObject({ plan: 'individual', plan_cancels: true, plan_renews_at: new Date((1_800_000_000 + DAY) * 1000).toISOString() })
  })
})

describe('the webhook', () => {
  it('upgrades the person when checkout completes', async () => {
    const { stripe } = fakeStripe({ sub_1: sub() })
    const m = memoryStore()
    const r = await handleEvent(stripe, m.store, PRICES, event('checkout.session.completed', { client_reference_id: U, customer: 'cus_1', subscription: 'sub_1', metadata: {} }))
    expect(r).toContain('individual')
    expect(m.p).toMatchObject({ plan: 'individual', stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1', subscription_status: 'active' })
  })

  it('follows plan changes and cancellation, reading the latest state from Stripe', async () => {
    const subs = { sub_1: sub({ price: 'price_fam' }) }
    const { stripe } = fakeStripe(subs)
    const m = memoryStore({ stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_1', plan: 'individual' })
    // the event's own copy says individual, but Stripe now says family: Stripe wins
    await handleEvent(stripe, m.store, PRICES, event('customer.subscription.updated', sub({ price: 'price_ind' })))
    expect(m.p.plan).toBe('family')

    subs.sub_1 = sub({ status: 'canceled', price: 'price_fam' })
    await handleEvent(stripe, m.store, PRICES, event('customer.subscription.deleted', subs.sub_1))
    expect(m.p).toMatchObject({ plan: 'free', subscription_status: 'canceled' })
  })

  it("an old subscription ending doesn't cancel the newer one", async () => {
    const { stripe } = fakeStripe({ sub_old: sub({ id: 'sub_old', status: 'canceled' }) })
    const m = memoryStore({ stripe_customer_id: 'cus_1', stripe_subscription_id: 'sub_new', plan: 'family' })
    expect(await handleEvent(stripe, m.store, PRICES, event('customer.subscription.deleted', { id: 'sub_old' }))).toMatch(/^ignored/)
    expect(m.p.plan).toBe('family')
  })

  it('finds the person from the subscription when the checkout event arrives late', async () => {
    const { stripe } = fakeStripe({ sub_1: sub() })
    const m = memoryStore()
    await handleEvent(stripe, m.store, PRICES, event('customer.subscription.created', { id: 'sub_1' }))
    expect(m.p).toMatchObject({ plan: 'individual', stripe_customer_id: 'cus_1' })
  })

  it('ignores events it has no use for, and subscriptions it cannot tie to anyone', async () => {
    const { stripe } = fakeStripe({ sub_x: sub({ id: 'sub_x', customer: 'cus_stranger', user_id: '' }) })
    const m = memoryStore()
    expect(await handleEvent(stripe, m.store, PRICES, event('invoice.paid', {}))).toBe('ignored: invoice.paid')
    expect(await handleEvent(stripe, m.store, PRICES, event('customer.subscription.updated', { id: 'sub_x' }))).toMatch(/^ignored: no person/)
    expect(m.p.plan).toBe('free')
  })

  it("only accepts events signed with the webhook secret (Stripe's own check)", async () => {
    const real = new Stripe('sk_test_unused')
    const payload = JSON.stringify({ id: 'evt_1', type: 'invoice.paid', data: { object: {} } })
    const good = await real.webhooks.generateTestHeaderStringAsync({ payload, secret: 'whsec_right' })
    await expect(real.webhooks.constructEventAsync(payload, good, 'whsec_right')).resolves.toMatchObject({ id: 'evt_1' })
    await expect(real.webhooks.constructEventAsync(payload, good, 'whsec_wrong')).rejects.toThrow()
    await expect(real.webhooks.constructEventAsync(payload.replace('invoice', 'customer'), good, 'whsec_right')).rejects.toThrow()
  })
})
