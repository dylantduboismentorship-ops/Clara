/**
 * POST /api/billing/webhook   (called by Stripe, never by the browser)
 *
 * Checks Stripe's signature on every event, then updates the person's plan. Answering with an
 * error makes Stripe retry for up to 3 days, so a short outage never loses a payment.
 *
 * Netlify environment variables: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_INDIVIDUAL,
 * STRIPE_PRICE_FAMILY, SUPABASE_URL, SUPABASE_SECRET_KEY
 */
import type { Config } from '@netlify/functions'
import { handleEvent, pricesFrom, stripeClient } from '../../server/billing'
import { billingStore, serviceClient } from '../../server/supabaseStores'

export default async (req: Request) => {
  const signature = req.headers.get('stripe-signature')
  const secret = Netlify.env.get('STRIPE_WEBHOOK_SECRET')
  if (!signature || !secret) return new Response('missing signature', { status: 400 })

  const stripe = stripeClient(Netlify.env.get('STRIPE_SECRET_KEY'))
  let event
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, secret)
  } catch {
    return new Response('bad signature', { status: 400 })
  }

  try {
    const db = serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY'))
    const prices = pricesFrom(Netlify.env.get('STRIPE_PRICE_INDIVIDUAL'), Netlify.env.get('STRIPE_PRICE_FAMILY'))
    const result = await handleEvent(stripe, billingStore(db), prices, event)
    console.log('stripe', event.type, event.id, result)
    return new Response('ok')
  } catch (e) {
    console.error('stripe webhook failed', event.type, event.id, e)
    return new Response('failed, please retry', { status: 500 })
  }
}

export const config: Config = { path: '/api/billing/webhook', method: 'POST' }
