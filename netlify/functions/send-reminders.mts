/**
 * Runs every 5 minutes on Netlify and sends Clara's texts:
 *   - appointment reminders to the account holder (server/reminders.ts)
 *   - a copy of each appointment reminder to family who want one (Family plan)
 *   - "running low" refill texts, to the account holder and family (server/notices.ts)
 *   - family texts when a refill is picked up, and a welcome text when a family member joins
 *
 * Needs these Netlify environment variables (Site configuration > Environment variables):
 *   SUPABASE_URL, SUPABASE_SECRET_KEY                       (server-only, never in the browser)
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_MESSAGING_SERVICE_SID
 * Optional:
 *   REMINDERS_DRY_RUN=1   log the texts instead of sending them (for testing before Twilio is approved)
 *
 * Until Supabase and Twilio (or dry run) are set up, it does nothing and says why in the function log.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { MAX_LATE_MS, TWILIO_OPTED_OUT, decide, sendSms, type DueReminder, type Outcome, type TwilioConfig } from '../../server/reminders'
import { decideNotice, type DueNotice } from '../../server/notices'

type Tally = { sent: number; skipped: number; failed: number }

export default async function handler() {
  const env = process.env
  const dryRun = env.REMINDERS_DRY_RUN === '1'
  const twilio =
    env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_MESSAGING_SERVICE_SID
      ? { accountSid: env.TWILIO_ACCOUNT_SID, authToken: env.TWILIO_AUTH_TOKEN, messagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID }
      : null

  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
    console.log('send-reminders: Supabase is not configured yet, nothing to do')
    return new Response('not configured', { status: 200 })
  }
  if (!twilio && !dryRun) {
    // Don't claim anything: texts stay queued until texting is set up
    console.log('send-reminders: Twilio is not configured yet (set REMINDERS_DRY_RUN=1 to test without it)')
    return new Response('texting not configured', { status: 200 })
  }

  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
  const now = new Date()
  const send = sender(db, dryRun ? null : twilio)

  /* ---------- appointment reminders ---------- */
  const { data, error } = await db.rpc('claim_due_reminders', { max_rows: 100 })
  if (error) {
    console.error('send-reminders: could not claim reminders', error)
    return new Response('claim failed', { status: 500 })
  }
  const due = (data ?? []) as DueReminder[]

  // Family copies go out even when the account holder doesn't get texts themselves (Mom may not text; her kids do)
  const copyable = due
    .filter((r) => r.appt_status === 'scheduled')
    .filter((r) => now.getTime() - new Date(r.send_at).getTime() <= MAX_LATE_MS && new Date(r.starts_at).getTime() > now.getTime())
    .map((r) => r.reminder_id)
  if (copyable.length) {
    const { error: e } = await db.rpc('queue_family_appointment_copies', { reminder_ids: copyable })
    if (e) console.error('send-reminders: could not queue family copies', e)
  }

  const reminders: Tally = { sent: 0, skipped: 0, failed: 0 }
  for (const r of due) {
    await send('reminders', r.reminder_id, decide(r, now), r.attempts, reminders, { table: 'profiles', id: r.user_id })
  }

  /* ---------- refill texts and family texts ---------- */
  const { error: qe } = await db.rpc('queue_refill_notices')
  if (qe) console.error('send-reminders: could not queue refill texts', qe)

  const { data: nData, error: ne } = await db.rpc('claim_due_notices', { max_rows: 100 })
  if (ne) console.error('send-reminders: could not claim notices', ne)
  const notices = (nData ?? []) as DueNotice[]
  const other: Tally = { sent: 0, skipped: 0, failed: 0 }
  const site = env.URL // Netlify sets this to the site's main address
  for (const n of notices) {
    const optOut = n.family_member_id ? { table: 'family_members' as const, id: n.family_member_id } : { table: 'profiles' as const, id: n.user_id }
    await send('notices', n.notice_id, decideNotice(n, now, site), n.attempts, other, optOut)
  }

  const t = (x: Tally) => `${x.sent} sent, ${x.skipped} skipped, ${x.failed} failed`
  console.log(
    `send-reminders: ${due.length} reminders (${t(reminders)}); ${notices.length} refill/family texts (${t(other)})${dryRun ? ' (dry run)' : ''}`,
  )
  return new Response(JSON.stringify({ reminders: { due: due.length, ...reminders }, notices: { due: notices.length, ...other } }), {
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Sends one text (or logs it in dry run) and records what happened on its row. */
function sender(db: SupabaseClient, twilio: TwilioConfig | null) {
  return async (
    table: 'reminders' | 'notices',
    id: string,
    outcome: Outcome,
    attempts: number,
    tally: Tally,
    optOut: { table: 'profiles' | 'family_members'; id: string },
  ) => {
    if (outcome.status !== 'send') {
      tally.skipped++
      await db.from(table).update({ status: outcome.status, error: outcome.reason }).eq('id', id)
      return
    }
    if (!twilio) {
      console.log(`send-reminders [dry run] to ${outcome.to.slice(0, -4)}****: ${outcome.body}`)
      await db.from(table).update({ status: 'sent', sent_at: new Date().toISOString(), provider_message_id: 'dry-run', error: null }).eq('id', id)
      tally.sent++
      return
    }
    const res = await sendSms(twilio, outcome.to, outcome.body)
    if (res.ok) {
      tally.sent++
      await db.from(table).update({ status: 'sent', sent_at: new Date().toISOString(), provider_message_id: res.id, error: null }).eq('id', id)
      return
    }
    tally.failed++
    // try again on the next run, up to 3 attempts; a STOP is final
    const final = res.code === TWILIO_OPTED_OUT || attempts >= 3
    await db.from(table).update({ status: final ? 'failed' : 'pending', error: res.error }).eq('id', id)
    if (res.code === TWILIO_OPTED_OUT) await db.from(optOut.table).update({ sms_opt_in: false }).eq('id', optOut.id)
  }
}

export const config = { schedule: '*/5 * * * *' }
