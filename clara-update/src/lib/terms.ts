import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { AGREEMENT_TEXT, TERMS_VERSION } from '../content/legal'

const PENDING = 'clara.terms.pending'

/** Has this account agreed to the current Terms of Use and Medical Disclaimer? */
export const hasAgreed = (user: User | null) => user?.user_metadata?.terms_version === TERMS_VERSION

/**
 * Someone ticked the agreement box before signing in. We don't know their account yet (the emailed link
 * signs them in), so remember it on this device and save it to the account the moment they're in.
 */
export function rememberAgreement(email: string) {
  try {
    localStorage.setItem(PENDING, JSON.stringify({ email: email.trim().toLowerCase(), version: TERMS_VERSION, at: new Date().toISOString() }))
  } catch {
    /* private mode: they'll be asked again after signing in */
  }
}

/** When this person ticked the box on this device, if they did. */
export function pendingAgreementFor(user: User): string | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING) ?? 'null')
    if (p && p.version === TERMS_VERSION && p.email === user.email?.toLowerCase()) return p.at
  } catch {
    /* nothing saved */
  }
  return null
}

/**
 * Saves the agreement on the account, and adds a permanent row to the agreements log (who, which version,
 * the exact words and when), which people can't edit or delete.
 */
export async function recordAgreement(agreedAt = new Date().toISOString()) {
  if (!supabase) return
  const { data, error } = await supabase.auth.updateUser({ data: { terms_version: TERMS_VERSION, terms_agreed_at: agreedAt } })
  if (error || !data.user) throw new Error("We couldn't save your agreement. Check your internet connection and try again.")
  await supabase.from('terms_agreements').insert({
    version: TERMS_VERSION,
    agreement_text: AGREEMENT_TEXT,
    agreed_at: agreedAt,
    user_agent: navigator.userAgent.slice(0, 300),
  })
  try {
    localStorage.removeItem(PENDING)
  } catch {
    /* fine */
  }
}

/** Forgets an agreement ticked on this device but not yet saved (used when an account is deleted). */
export function forgetPendingAgreement() {
  try {
    localStorage.removeItem(PENDING)
  } catch {
    /* fine */
  }
}
