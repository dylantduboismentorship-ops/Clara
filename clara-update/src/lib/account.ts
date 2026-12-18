import { supabase } from './supabase'
import { clearDeviceCopy } from './careTeam'
import { forgetPendingAgreement } from './terms'

const DELETED_FLAG = 'clara.accountDeleted'

/**
 * Permanently deletes the signed-in person's account and everything in it, then clears this
 * device and signs out. Throws a plain-English message if it didn't happen (nothing is lost then).
 */
export async function deleteMyAccount(confirm: string): Promise<void> {
  if (!supabase) throw new Error('Accounts are not switched on yet.')
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Please sign in again, then try once more.')

  let res: Response
  try {
    res = await fetch('/api/account/delete', {
      method: 'POST',
      headers: { authorization: `Bearer ${data.session.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ confirm }),
    })
  } catch {
    throw new Error("We couldn't reach Clara just now. Check your internet connection and try again. Nothing was deleted.")
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string }
  if (!res.ok) {
    if (body.error === 'bad_confirm') throw new Error('Type DELETE in the box to confirm.')
    if (body.error === 'signed_out') throw new Error('Please sign in again, then try once more.')
    if (body.error === 'billing_not_ready') throw new Error("We couldn't reach billing to stop your plan, so nothing was deleted. Please try again later.")
    throw new Error('Something went wrong and your account was not deleted. Please try again in a few minutes.')
  }

  // the account is gone: leave nothing behind on this device
  clearDeviceCopy()
  forgetPendingAgreement()
  try {
    sessionStorage.setItem(DELETED_FLAG, '1')
  } catch {
    /* private mode */
  }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
}

/** True right after an account was deleted on this device (to show the confirmation). */
export function justDeleted(): boolean {
  try {
    return sessionStorage.getItem(DELETED_FLAG) === '1'
  } catch {
    return false
  }
}

/** Shown once: clears the note after the confirmation is on screen. */
export function forgetDeleted() {
  try {
    sessionStorage.removeItem(DELETED_FLAG)
  } catch {
    /* fine */
  }
}
