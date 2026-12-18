/**
 * Stripe billing. Checkout and the billing portal are Stripe's own hosted pages, so card
 * details never touch this site. The webhook is the only thing that changes someone's plan.
 */
import Stripe from 'stripe'

export type PaidPlan = 'individual' | 'family'
export type Prices = Record<PaidPlan, string>

/** The parts of the Stripe client this file uses (lets tests pass a fake). */
export type StripeLike = {
  checkout: { sessions: Pick<Stripe['checkout']['sessions'], 'create'> }
  billingPortal: { sessions: Pick<Stripe['billingPortal']['sessions'], 'create'> }
  subscriptions: Pick<Stripe['subscriptions'], 'retrieve'>
}

export type BillingProfile = {
  plan: string
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
}

export type SubscriptionState = {
  plan: 'free' | PaidPlan
  stripe_subscription_id: string
  subscription_status: string
  plan_renews_at: string | null
  plan_cancels: boolean
}

export interface BillingStore {
  profile(userId: string): Promise<BillingProfile | null>
  userForCustomer(customerId: string): Promise<string | null>
  setCustomer(userId: string, customerId: string): Promise<void>
  saveSubscription(userId: string, state: SubscriptionState): Promise<void>
}

export class BillingError extends Error {
  constructor(
    readonly code: 'not_ready' | 'already_paid' | 'no_customer' | 'bad_plan',
    message: string,
  ) {
    super(message)
  }
}

export function stripeClient(secret: string | undefined): Stripe {
  if (!secret) throw new BillingError('not_ready', 'STRIPE_SECRET_KEY is not set in Netlify')
  return new Stripe(secret)
}

export function pricesFrom(individual: string | undefined, family: string | undefined): Prices {
  if (!individual || !family) throw new BillingError('not_ready', 'STRIPE_PRICE_INDIVIDUAL and STRIPE_PRICE_FAMILY must be set in Netlify')
  return { individual, family }
}

export const isPaidPlan = (p: unknown): p is PaidPlan => p === 'individual' || p === 'family'

/** Sends someone to Stripe's checkout page for a plan. Returns the page's address. */
export async function startCheckout(
  stripe: StripeLike,
  store: BillingStore,
  prices: Prices,
  who: { userId: string; email: string | null },
  plan: unknown,
  origin: string,
): Promise<string> {
  if (!isPaidPlan(plan)) throw new BillingError('bad_plan', 'Pick the Individual or Family plan')
  const profile = await store.profile(who.userId)
  if (profile && profile.plan !== 'free') throw new BillingError('already_paid', 'Already on a paid plan: use the billing portal to change it')

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: prices[plan], quantity: 1 }],
    client_reference_id: who.userId,
    // someone coming back after cancelling keeps their Stripe history; new people get a customer made by Checkout
    ...(profile?.stripe_customer_id ? { customer: profile.stripe_customer_id } : who.email ? { customer_email: who.email } : {}),
    metadata: { user_id: who.userId },
    subscription_data: { metadata: { user_id: who.userId } },
    allow_promotion_codes: true,
    success_url: `${origin}/#/plan?checkout=done`,
    cancel_url: `${origin}/#pricing`,
  })
  if (!session.url) throw new Error('Stripe returned no checkout address')
  return session.url
}

/** Stripe's billing portal: change plan, update the card, see invoices, cancel. */
export async function openPortal(stripe: StripeLike, store: BillingStore, userId: string, origin: string): Promise<string> {
  const profile = await store.profile(userId)
  if (!profile?.stripe_customer_id) throw new BillingError('no_customer', 'No billing account yet')
  const session = await stripe.billingPortal.sessions.create({ customer: profile.stripe_customer_id, return_url: `${origin}/#/plan` })
  return session.url
}

/** Paying (or in the retry window after a failed card) keeps the plan; anything else drops to free. */
const KEEPS_ACCESS = new Set(['active', 'trialing', 'past_due'])

export function stateOf(sub: Stripe.Subscription, prices: Prices): SubscriptionState {
  const item = sub.items.data[0]
  const priceId = item?.price.id
  const tier: PaidPlan | null = priceId === prices.family ? 'family' : priceId === prices.individual ? 'individual' : null
  const ends = sub.cancel_at ?? item?.current_period_end ?? null
  return {
    plan: tier && KEEPS_ACCESS.has(sub.status) ? tier : 'free',
    stripe_subscription_id: sub.id,
    subscription_status: sub.status,
    plan_renews_at: ends ? new Date(ends * 1000).toISOString() : null,
    plan_cancels: sub.cancel_at_period_end || sub.cancel_at !== null,
  }
}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === 'string' ? x : (x?.id ?? null))

/**
 * Applies one Stripe event. Always re-reads the subscription from Stripe instead of trusting the
 * event's copy, so events arriving late or out of order can't leave a stale plan behind.
 */
export async function handleEvent(stripe: StripeLike, store: BillingStore, prices: Prices, event: Stripe.Event): Promise<string> {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object
      const userId = session.client_reference_id ?? session.metadata?.user_id
      const customer = idOf(session.customer)
      if (!userId || !customer) return 'ignored: no person on the checkout'
      await store.setCustomer(userId, customer)
      const subId = idOf(session.subscription)
      return subId ? sync(stripe, store, prices, subId) : 'saved customer'
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed':
      return sync(stripe, store, prices, event.data.object.id)
    default:
      return `ignored: ${event.type}`
  }
}

async function sync(stripe: StripeLike, store: BillingStore, prices: Prices, subscriptionId: string): Promise<string> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId)
  const customer = idOf(sub.customer)
  let userId = customer ? await store.userForCustomer(customer) : null
  if (!userId && sub.metadata?.user_id) {
    userId = sub.metadata.user_id
    if (customer) await store.setCustomer(userId, customer)
  }
  if (!userId) return `ignored: no person for subscription ${sub.id}`

  const state = stateOf(sub, prices)
  const profile = await store.profile(userId)
  // An old subscription ending must not cancel a newer one the person has since started.
  if (profile?.stripe_subscription_id && profile.stripe_subscription_id !== sub.id && state.plan === 'free') {
    return `ignored: old subscription ${sub.id}`
  }
  await store.saveSubscription(userId, state)
  return `${userId} → ${state.plan} (${state.subscription_status})`
}
