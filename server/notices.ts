/**
 * Refill texts and family texts: whether to send, and what to say.
 * Kept free of Netlify/Supabase specifics so it can be tested on its own.
 *
 * Privacy: like appointment reminders, these never name a doctor, a medicine or a reason for a
 * visit. The details stay in the person's account.
 */
import { alertsInWords, firstName } from '../src/content/family'
import { refillLink } from '../src/lib/pharmacyLinks'
import { MAX_LATE_MS, SENDER, whenText, type Outcome } from './reminders'

export type NoticeKind = 'refill_week' | 'refill_soon' | 'refill_done' | 'appointment' | 'family_welcome'

export type DueNotice = {
  notice_id: string
  user_id: string
  family_member_id: string | null
  kind: NoticeKind
  data: { days_left?: number; pharmacy?: string | null; pharmacy_phone?: string | null; starts_at?: string; alerts?: string[] }
  send_at: string
  attempts: number
  phone: string | null
  sms_opt_in: boolean
  recipient_name: string | null
  owner_name: string | null
  timezone: string
  plan: string
}

/** Refill and welcome texts aren't tied to an exact minute, but a day-old one is stale. */
export const NOTICE_MAX_LATE_MS = 12 * 60 * 60 * 1000

const STOP = 'Reply STOP to stop texts.'

export function decideNotice(n: DueNotice, now: Date, siteUrl?: string): Outcome {
  const family = !!n.family_member_id
  if (family && n.plan !== 'family') return { status: 'skipped', reason: 'family alerts need the Family plan' }
  if (!family && n.plan !== 'individual' && n.plan !== 'family') return { status: 'skipped', reason: 'refill texts need a paid plan' }
  if (!family && n.kind !== 'refill_week' && n.kind !== 'refill_soon') return { status: 'skipped', reason: `${n.kind} is only sent to family` }

  const late = now.getTime() - new Date(n.send_at).getTime()
  if (n.kind === 'appointment') {
    if (late > MAX_LATE_MS) return { status: 'missed', reason: 'too late to be useful' }
    if (!n.data.starts_at || new Date(n.data.starts_at).getTime() <= now.getTime()) return { status: 'missed', reason: 'appointment already started' }
  } else if (late > NOTICE_MAX_LATE_MS) {
    return { status: 'missed', reason: 'too late to be useful' }
  }
  if (!n.phone) return { status: 'skipped', reason: 'no mobile number on file' }
  if (!n.sms_opt_in) return { status: 'skipped', reason: 'has not agreed to texts' }
  return { status: 'send', to: n.phone, body: composeNotice(n, now, siteUrl) }
}

export const runsOutText = (days: number) => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in about ${days} days`)

export function composeNotice(n: DueNotice, now: Date, siteUrl?: string): string {
  const first = firstName(n.recipient_name)
  const hi = first ? `Hi ${first}, it's Clara from ${SENDER}.` : `Hi, it's Clara from ${SENDER}.`
  const owner = firstName(n.owner_name) ?? 'your family member'
  const pharmacy = n.data.pharmacy?.trim()
  const days = runsOutText(n.data.days_left ?? 0)

  switch (n.kind) {
    case 'refill_week':
    case 'refill_soon':
      if (!n.family_member_id) {
        const online = refillLink(pharmacy)
        if (online) {
          const see = siteUrl ? `See which one in Clara: ${siteUrl}/#/medications` : 'Open Clara to see which one.'
          return `${hi} One of your medicines runs out ${days}. Refill at ${online.chain}: ${online.url} ${see} ${STOP}`
        }
        const see = `Open Clara to see which one${pharmacy ? ` and call ${pharmacy}` : ''}`
        return `${hi} A refill is coming up: one of your medicines runs out ${days}. ${siteUrl ? `${see}: ${siteUrl}/#/medications` : `${see}.`} ${STOP}`
      }
      return `${hi} Heads-up: one of ${owner}'s medicines runs out ${days}.${
        pharmacy ? ` Their pharmacy is ${pharmacy}${n.data.pharmacy_phone ? ` (${n.data.pharmacy_phone})` : ''}.` : ''
      } ${STOP}`
    case 'refill_done':
      return `${hi} Good news: ${owner} picked up a refill${pharmacy ? ` at ${pharmacy}` : ''}. ${STOP}`
    case 'appointment':
      return `${hi} Reminder: ${owner} has an appointment ${whenText(new Date(n.data.starts_at!), now, n.timezone)}. ${STOP}`
    case 'family_welcome':
      return `Hi${first ? ` ${first}` : ''}, you're signed up for texts from Clara at ${SENDER} about ${owner}'s ${alertsInWords(
        n.data.alerts ?? [],
      )}. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.`
  }
}
