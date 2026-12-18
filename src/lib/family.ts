/**
 * Family alerts (Family plan): the people the account holder keeps in the loop by text.
 * The account holder picks who and which alerts; each family member gives their own number and
 * agrees to texts through an invite link (#/join/<token>). See server/family.ts.
 */
import { supabase } from './supabase'
import type { FamilyAlert } from '../content/family'

export type FamilyMember = {
  id: string
  name: string
  relationship: string | null
  alerts: FamilyAlert[]
  invite_token: string
  phone: string | null
  sms_opt_in: boolean
  created_at: string
}

export type MemberState = 'joined' | 'stopped' | 'invited'

/** joined: getting texts. stopped: they replied STOP. invited: they haven't opened the link yet. */
export const memberState = (m: Pick<FamilyMember, 'phone' | 'sms_opt_in'>): MemberState =>
  m.sms_opt_in ? 'joined' : m.phone ? 'stopped' : 'invited'

export const MAX_FAMILY = 5

export const inviteLink = (token: string, origin = location.origin) => `${origin}/#/join/${token}`

const COLUMNS = 'id, name, relationship, alerts, invite_token, phone, sms_opt_in, created_at'

function friendly(message: string) {
  if (/Family plan/i.test(message) && /up to 5/i.test(message)) return 'The Family plan includes up to 5 family members.'
  if (/Family plan/i.test(message)) return 'Family alerts are part of the Family plan.'
  if (/fetch|network|load failed/i.test(message)) return "We couldn't reach Clara just now. Check your connection and try again."
  return 'Something went wrong. Please try again.'
}

async function db() {
  if (!supabase) throw new Error('Accounts are not switched on yet.')
  return supabase
}

export async function listFamily(): Promise<FamilyMember[]> {
  const { data, error } = await (await db()).from('family_members').select(COLUMNS).order('created_at')
  if (error) throw new Error(friendly(error.message))
  return data as FamilyMember[]
}

export async function addFamily(m: { name: string; relationship: string; alerts: FamilyAlert[] }): Promise<FamilyMember> {
  const { data, error } = await (await db())
    .from('family_members')
    .insert({ name: m.name.trim(), relationship: m.relationship.trim() || null, alerts: m.alerts })
    .select(COLUMNS)
    .single()
  if (error) throw new Error(friendly(error.message))
  return data as FamilyMember
}

export async function setAlerts(id: string, alerts: FamilyAlert[]) {
  const { error } = await (await db()).from('family_members').update({ alerts }).eq('id', id)
  if (error) throw new Error(friendly(error.message))
}

export async function removeFamily(id: string) {
  const { error } = await (await db()).from('family_members').delete().eq('id', id)
  if (error) throw new Error(friendly(error.message))
}

/* ---------- the invite page, for someone without an account ---------- */

export type InviteInfo = { owner: string; name: string; alerts: FamilyAlert[]; joined: boolean }

async function inviteCall(init?: RequestInit, token?: string): Promise<InviteInfo & { message?: string }> {
  let res: Response
  try {
    res = await fetch(token ? `/api/family/invite?t=${encodeURIComponent(token)}` : '/api/family/invite', init)
  } catch {
    throw new Error("We couldn't reach Clara just now. Check your connection and try again.")
  }
  const json = (await res.json().catch(() => ({}))) as InviteInfo & { message?: string }
  if (!res.ok) throw new Error(json.message || 'Something went wrong. Please try again in a minute.')
  return json
}

export const getInvite = (token: string) => inviteCall(undefined, token)

export const joinFamily = (token: string, phone: string) =>
  inviteCall({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t: token, phone, agree: true }) })
