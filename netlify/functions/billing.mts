/**
 * POST /api/billing/checkout  { plan: 'individual' | 'family' }  → { url } of Stripe's checkout page
 * POST /api/billing/portal                                       → { url } of Stripe's billing portal
 * Both need the signed-in person's session token in Authorization.
 *
 * Netlify environment variables: STRIPE_SECRET_KEY, STRIPE_PRICE_INDIVIDUAL, STRIPE_PRICE_FAMILY,
 * SUPABASE_URL, SUPABASE_SECRET_KEY
 */
import type { Config, Context } from '@netlify/functions'
import { BillingError, openPortal, pricesFrom, startCheckout, stripeClient } from '../../server/billing'
import { billingStore, personFrom, serviceClient } from '../../server/supabaseStores'

const reply = (body: unknown, status = 200) => Response.json(body, { status })

export default async (req: Request, context: Context) => {
  try {
    const db = serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY'))
    const who = await personFrom(req, db)
    if (!who) return reply({ error: 'signed_out' }, 401)
    const stripe = stripeClient(Netlify.env.get('STRIPE_SECRET_KEY'))
    const origin = new URL(req.url).origin
    const store = billingStore(db)

    if (context.params.action === 'portal') return reply({ url: await openPortal(stripe, store, who.userId, origin) })

    const { plan } = (await req.json().catch(() => ({}))) as { plan?: unknown }
    const prices = pricesFrom(Netlify.env.get('STRIPE_PRICE_INDIVIDUAL'), Netlify.env.get('STRIPE_PRICE_FAMILY'))
    return reply({ url: await startCheckout(stripe, store, prices, who, plan, origin) })
  } catch (e) {
    if (e instanceof BillingError) {
      if (e.code === 'not_ready') console.error('billing not set up:', e.message)
      return reply({ error: e.code }, e.code === 'not_ready' ? 503 : 409)
    }
    console.error('billing failed', e)
    return reply({ error: 'failed' }, 500)
  }
}

export const config: Config = {
  path: '/api/billing/:action(checkout|portal)',
  method: 'POST',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
