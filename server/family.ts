/**
 * Family invites: the account holder adds someone and sends them a link. The family member opens
 * it, enters their own mobile number and agrees to texts. Only then does Clara text them.
 * Kept free of Netlify/Supabase specifics so it can be tested on its own.
 */
import { familySmsConsent, firstName } from '../src/content/family'
import { toE164 } from '../src/lib/phone'

export type Invite = {
  id: string
  user_id: string
  name: string
  alerts: string[]
  phone: string | null
  sms_opt_in: boolean
  owner_name: string | null
  owner_plan: string
}

export interface FamilyStore {
  findInvite(token: string): Promise<Invite | null>
  optIn(id: string, phone: string, consentText: string): Promise<void>
  queueWelcome(invite: Invite): Promise<void>
}

export class FamilyError extends Error {
  constructor(
    public code: 'not_found' | 'not_available' | 'bad_phone' | 'no_consent',
    message: string,
  ) {
    super(message)
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const ownerOf = (i: Pick<Invite, 'owner_name'>) => firstName(i.owner_name) ?? 'your family member'

async function find(store: FamilyStore, token: unknown): Promise<Invite> {
  const invite = typeof token === 'string' && UUID.test(token) ? await store.findInvite(token.toLowerCase()) : null
  if (!invite) throw new FamilyError('not_found', 'This invite link has expired or was removed. Ask for a new one.')
  if (invite.owner_plan !== 'family') {
    throw new FamilyError('not_available', `Family alerts aren't turned on for this account right now. Ask ${ownerOf(invite)} to check their plan.`)
  }
  return invite
}

/** What the invite page shows. Only first names, never anything about anyone's health. */
export async function describeInvite(store: FamilyStore, token: unknown) {
  const i = await find(store, token)
  return { owner: ownerOf(i), name: firstName(i.name) ?? i.name, alerts: i.alerts, joined: i.sms_opt_in }
}

/** The family member agrees to texts at their own number. */
export async function acceptInvite(store: FamilyStore, token: unknown, body: { phone?: unknown; agree?: unknown }) {
  const i = await find(store, token)
  if (body.agree !== true) throw new FamilyError('no_consent', 'Please tick the box to agree to texts.')
  const phone = typeof body.phone === 'string' ? toE164(body.phone) : null
  if (!phone) throw new FamilyError('bad_phone', 'Please enter a 10-digit US mobile number.')
  if (i.sms_opt_in && i.phone === phone) return { joined: true as const, already: true }
  await store.optIn(i.id, phone, familySmsConsent(ownerOf(i), i.alerts))
  await store.queueWelcome({ ...i, phone, sms_opt_in: true })
  return { joined: true as const, already: false }
}
