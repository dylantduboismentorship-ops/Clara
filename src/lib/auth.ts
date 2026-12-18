import { useEffect, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { BRAND } from '../content/brand'

/** Who is signed in, kept up to date. */
export function useSession(): { user: User | null; ready: boolean } {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  return { user: session?.user ?? null, ready }
}

const NOT_READY = 'Accounts are not switched on yet.'

/**
 * Email a sign-in link (and a code, once Clara's own email templates are switched on).
 * New emails get an account automatically. The link brings people back to this same site.
 */
export async function sendCode(email: string) {
  if (!supabase) throw new Error(NOT_READY)
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/` },
  })
  if (error) throw new Error(friendly(error.message))
}

export async function verifyCode(email: string, code: string): Promise<User> {
  if (!supabase) throw new Error(NOT_READY)
  const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.replace(/\D/g, ''), type: 'email' })
  if (error || !data.user) throw new Error(friendly(error?.message ?? 'That code did not work.'))
  return data.user
}

export async function signOut() {
  await supabase?.auth.signOut()
}

function friendly(msg: string) {
  if (/fetch|network|load failed/i.test(msg)) return "We couldn't reach Clara just now. Check your internet connection and try again."
  if (/expired|invalid/i.test(msg)) return "That code didn't work or has expired. Check the newest email, or send a new code."
  if (/rate|too many|seconds/i.test(msg)) return 'Too many tries. Wait a minute, then send a new code.'
  if (/email/i.test(msg) && /valid/i.test(msg)) return 'Please check the email address.'
  return msg
}

/** US mobile numbers → +1XXXXXXXXXX. Returns null if it isn't a usable number. */
export function toE164(input: string): string | null {
  const d = input.replace(/\D/g, '')
  if (d.length === 10) return `+1${d}`
  if (d.length === 11 && d.startsWith('1')) return `+${d}`
  return null
}

/** The exact words people agree to for texts (US carriers require clear opt-in language). */
export const SMS_CONSENT =
  `Yes, ${BRAND.name} can text me appointment reminders and refill updates from Clara at this number. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help. Agreeing isn't required to use Clara.`
