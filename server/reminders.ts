/**
 * Clara's text reminders: what to say, whether to send, and the Twilio call.
 * Kept free of Netlify/Supabase specifics so it can be tested on its own.
 *
 * Privacy: texts carry no medical details (no doctor, specialty or reason), only
 * "you have an appointment" and the time. The details live in the person's account.
 */

import { BRAND } from '../src/content/brand'

export type DueReminder = {
  reminder_id: string
  user_id: string
  channel: string
  offset_id: string
  send_at: string
  attempts: number
  phone: string | null
  sms_opt_in: boolean
  full_name: string | null
  timezone: string
  starts_at: string
  appt_status: string
}

export type Outcome =
  | { status: 'send'; to: string; body: string }
  | { status: 'skipped' | 'missed'; reason: string }

/** A reminder this late is no longer useful: don't text someone "2 hours before" after the visit. */
export const MAX_LATE_MS = 30 * 60 * 1000

export function decide(r: DueReminder, now: Date): Outcome {
  if (r.appt_status !== 'scheduled') return { status: 'skipped', reason: `appointment ${r.appt_status}` }
  if (r.channel !== 'text') return { status: 'skipped', reason: `${r.channel} reminders are not wired up yet` }
  if (now.getTime() - new Date(r.send_at).getTime() > MAX_LATE_MS) return { status: 'missed', reason: 'too late to be useful' }
  if (new Date(r.starts_at).getTime() <= now.getTime()) return { status: 'missed', reason: 'appointment already started' }
  if (!r.phone) return { status: 'skipped', reason: 'no mobile number on file' }
  if (!r.sms_opt_in) return { status: 'skipped', reason: 'has not agreed to texts' }
  return { status: 'send', to: r.phone, body: composeText(r, now) }
}

/** "today at 10:00 AM", "tomorrow at 9:30 AM", "on Thursday, Jan 14 at 2:15 PM", in their time zone */
export function whenText(startsAt: Date, now: Date, timeZone: string): string {
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(startsAt)
  const diffDays = Math.round((Date.parse(day(startsAt)) - Date.parse(day(now))) / 86400000)
  if (diffDays === 0) return `today at ${time}`
  if (diffDays === 1) return `tomorrow at ${time}`
  const date = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long', month: 'short', day: 'numeric' }).format(startsAt)
  return `on ${date} at ${time}`
}

/** US carriers require every text to name who it is from. Follows the brand name in src/content/brand.ts. */
export const SENDER = BRAND.name

export function composeText(r: Pick<DueReminder, 'full_name' | 'starts_at' | 'timezone'>, now: Date): string {
  const first = r.full_name?.trim().split(/\s+/)[0]
  const hi = first ? `Hi ${first}, it's Clara from ${SENDER}.` : `Hi, it's Clara from ${SENDER}.`
  return `${hi} Reminder: you have an appointment ${whenText(new Date(r.starts_at), now, r.timezone)}. Open Clara for the details. Reply STOP to stop texts.`
}

export type TwilioConfig = { accountSid: string; authToken: string; messagingServiceSid: string }

export type SendResult = { ok: true; id: string } | { ok: false; code?: number; error: string }

/** Twilio's Messages API. The Messaging Service handles the sending number, STOP/HELP and carrier registration. */
export async function sendSms(cfg: TwilioConfig, to: string, body: string, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${cfg.accountSid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${cfg.accountSid}:${cfg.authToken}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, MessagingServiceSid: cfg.messagingServiceSid, Body: body }),
  })
  const data = (await res.json().catch(() => ({}))) as { sid?: string; code?: number; message?: string }
  if (res.ok && data.sid) return { ok: true, id: data.sid }
  return { ok: false, code: data.code, error: data.message ?? `Twilio error ${res.status}` }
}

/** Twilio 21610: the person texted STOP. Respect it everywhere. */
export const TWILIO_OPTED_OUT = 21610
