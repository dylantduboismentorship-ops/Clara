/**
 * Runs every 5 minutes on Netlify: takes the reminders that are due and texts them.
 *
 * Needs these Netlify environment variables (Site configuration > Environment variables):
 *   SUPABASE_URL, SUPABASE_SECRET_KEY                       (server-only, never in the browser)
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_MESSAGING_SERVICE_SID
 * Optional:
 *   REMINDERS_DRY_RUN=1   log the texts instead of sending them (for testing before Twilio is approved)
 *
 * Until Supabase and Twilio (or dry run) are set up, it does nothing and says why in the function log.
 */
import { createClient } from '@supabase/supabase-js'
import { TWILIO_OPTED_OUT, decide, sendSms, type DueReminder } from '../../server/reminders'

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
    // Don't claim anything: reminders stay queued until texting is set up
    console.log('send-reminders: Twilio is not configured yet (set REMINDERS_DRY_RUN=1 to test without it)')
    return new Response('texting not configured', { status: 200 })
  }

  const db = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('claim_due_reminders', { max_rows: 100 })
  if (error) {
    console.error('send-reminders: could not claim reminders', error)
    return new Response('claim failed', { status: 500 })
  }

  const due = (data ?? []) as DueReminder[]
  const now = new Date()
  let sent = 0, skipped = 0, failed = 0

  for (const r of due) {
    const outcome = decide(r, now)
    if (outcome.status !== 'send') {
      skipped++
      await db.from('reminders').update({ status: outcome.status, error: outcome.reason }).eq('id', r.reminder_id)
      continue
    }

    if (dryRun || !twilio) {
      console.log(`send-reminders [dry run] to ${outcome.to.slice(0, -4)}****: ${outcome.body}`)
      await db.from('reminders').update({ status: 'sent', sent_at: now.toISOString(), provider_message_id: 'dry-run', error: null }).eq('id', r.reminder_id)
      sent++
      continue
    }

    const res = await sendSms(twilio, outcome.to, outcome.body)
    if (res.ok) {
      sent++
      await db.from('reminders').update({ status: 'sent', sent_at: new Date().toISOString(), provider_message_id: res.id, error: null }).eq('id', r.reminder_id)
    } else {
      failed++
      // try again on the next run, up to 3 attempts; a STOP is final
      const final = res.code === TWILIO_OPTED_OUT || r.attempts >= 3
      await db.from('reminders').update({ status: final ? 'failed' : 'pending', error: res.error }).eq('id', r.reminder_id)
      if (res.code === TWILIO_OPTED_OUT) await db.from('profiles').update({ sms_opt_in: false }).eq('id', r.user_id)
    }
  }

  console.log(`send-reminders: ${due.length} due, ${sent} sent, ${skipped} skipped, ${failed} failed${dryRun ? ' (dry run)' : ''}`)
  return new Response(JSON.stringify({ due: due.length, sent, skipped, failed }), { headers: { 'Content-Type': 'application/json' } })
}

export const config = { schedule: '*/5 * * * *' }
