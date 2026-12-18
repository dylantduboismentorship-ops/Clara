/**
 * Plans and payment. Checkout and billing are Stripe's own hosted pages: this site never sees
 * a card number. The plan itself is only ever changed by the server when Stripe confirms it.
 */
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type PlanName = 'free' | 'individual' | 'family'
export type PaidPlan = Exclude<PlanName, 'free'>

export type MyPlan = {
  plan: PlanName
  status: string | null
  renewsAt: string | null
  cancels: boolean
  hasBilling: boolean
}

export const PLAN_LABEL: Record<PlanName, string> = { free: 'Free', individual: 'Individual', family: 'Family' }

/** Billing isn't switched on yet (keys missing in Netlify): the buttons fall back to the waitlist. */
export class BillingNotReady extends Error {}

async function call(path: string, body?: unknown): Promise<{ url?: string; error?: string; status: number }> {
  if (!supabase) throw new BillingNotReady()
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Please sign in again.')
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify(body ?? {}),
  })
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
  return { ...json, status: res.status }
}

/** Opens Stripe's billing portal (change plan, card, invoices, cancel). */
export async function openBilling(): Promise<void> {
  const r = await call('/api/billing/portal')
  if (r.status === 503) throw new BillingNotReady()
  if (!r.url) throw new Error("Couldn't open billing just now. Please try again.")
  location.href = r.url
}

/** Sends the person to Stripe's checkout page. Someone already paying goes to the portal instead. */
export async function checkout(plan: PaidPlan): Promise<void> {
  const r = await call('/api/billing/checkout', { plan })
  if (r.status === 503) throw new BillingNotReady()
  if (r.error === 'already_paid') return openBilling()
  if (!r.url) throw new Error("Couldn't open checkout just now. Please try again.")
  location.href = r.url
}

export async function getMyPlan(): Promise<MyPlan | null> {
  if (!supabase) return null
  const { data: s } = await supabase.auth.getSession()
  if (!s.session) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('plan, subscription_status, plan_renews_at, plan_cancels, stripe_customer_id')
    .eq('id', s.session.user.id)
    .maybeSingle()
  if (error || !data) return null
  const p = data as { plan: PlanName; subscription_status: string | null; plan_renews_at: string | null; plan_cancels: boolean; stripe_customer_id: string | null }
  return { plan: p.plan, status: p.subscription_status, renewsAt: p.plan_renews_at, cancels: p.plan_cancels, hasBilling: !!p.stripe_customer_id }
}

/** The signed-in person's plan, re-read when `refresh` changes. Null when signed out or unknown. */
export function useMyPlan(refresh: unknown): MyPlan | null {
  const [plan, setPlan] = useState<MyPlan | null>(null)
  useEffect(() => {
    let live = true
    getMyPlan()
      .then((p) => live && setPlan(p))
      .catch(() => live && setPlan(null))
    return () => {
      live = false
    }
  }, [refresh])
  return plan
}
