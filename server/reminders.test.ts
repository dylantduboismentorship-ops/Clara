import { describe, expect, it, vi } from 'vitest'
import { composeText, decide, sendSms, whenText, type DueReminder } from './reminders'

const NOW = new Date('2027-01-13T15:00:00Z') // Wed Jan 13, 10:00 AM in New York
const base: DueReminder = {
  reminder_id: 'r1',
  user_id: 'u1',
  channel: 'text',
  offset_id: '1d',
  send_at: '2027-01-13T15:00:00Z',
  attempts: 1,
  phone: '+18135550123',
  sms_opt_in: true,
  full_name: 'Pat Lee',
  timezone: 'America/New_York',
  starts_at: '2027-01-14T15:00:00Z', // Thu Jan 14, 10:00 AM New York
  appt_status: 'scheduled',
}

describe('the reminder text', () => {
  it('reads naturally in the person\'s own time zone', () => {
    expect(composeText(base, NOW)).toBe(
      "Hi Pat, it's Clara from In Your Corner. Reminder: you have an appointment tomorrow at 10:00 AM. Open Clara for the details. Reply STOP to stop texts.",
    )
  })

  it('says today, tomorrow, or the day and date', () => {
    const tz = 'America/New_York'
    expect(whenText(new Date('2027-01-13T19:30:00Z'), NOW, tz)).toBe('today at 2:30 PM')
    expect(whenText(new Date('2027-01-14T14:30:00Z'), NOW, tz)).toBe('tomorrow at 9:30 AM')
    expect(whenText(new Date('2027-01-20T19:15:00Z'), NOW, tz)).toBe('on Wednesday, Jan 20 at 2:15 PM')
    // same moment, different time zone
    expect(whenText(new Date('2027-01-14T15:00:00Z'), NOW, 'America/Los_Angeles')).toBe('tomorrow at 7:00 AM')
  })

  it('works without a name and never includes medical details', () => {
    const t = composeText({ ...base, full_name: null }, NOW)
    expect(t.startsWith("Hi, it's Clara from In Your Corner.")).toBe(true)
    expect(t).not.toMatch(/cardio|doctor|Dr\./i)
  })
})

describe('whether to send', () => {
  it('sends when everything is in order', () => {
    expect(decide(base, NOW)).toMatchObject({ status: 'send', to: '+18135550123' })
  })
  it('skips people who have not agreed to texts or have no number', () => {
    expect(decide({ ...base, sms_opt_in: false }, NOW)).toMatchObject({ status: 'skipped' })
    expect(decide({ ...base, phone: null }, NOW)).toMatchObject({ status: 'skipped' })
  })
  it('skips cancelled appointments', () => {
    expect(decide({ ...base, appt_status: 'cancelled' }, NOW)).toMatchObject({ status: 'skipped' })
  })
  it('does not send a reminder that is more than 30 minutes late, or after the visit started', () => {
    expect(decide({ ...base, send_at: '2027-01-13T14:00:00Z' }, NOW)).toMatchObject({ status: 'missed' })
    expect(decide({ ...base, starts_at: '2027-01-13T14:59:00Z' }, NOW)).toMatchObject({ status: 'missed' })
  })
})

describe('Twilio', () => {
  const cfg = { accountSid: 'AC123', authToken: 'secret', messagingServiceSid: 'MG456' }

  it('posts the text to the Messages API through the Messaging Service', async () => {
    const fake = vi.fn(async () => new Response(JSON.stringify({ sid: 'SM789' }), { status: 201 }))
    const res = await sendSms(cfg, '+18135550123', 'Hello', fake as unknown as typeof fetch)
    expect(res).toEqual({ ok: true, id: 'SM789' })
    const [url, init] = fake.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json')
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa('AC123:secret')}`)
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({ To: '+18135550123', MessagingServiceSid: 'MG456', Body: 'Hello' })
  })

  it('reports Twilio errors, including people who texted STOP', async () => {
    const fake = async () => new Response(JSON.stringify({ code: 21610, message: 'Attempt to send to unsubscribed recipient' }), { status: 400 })
    expect(await sendSms(cfg, '+18135550123', 'Hello', fake as unknown as typeof fetch)).toEqual({
      ok: false,
      code: 21610,
      error: 'Attempt to send to unsubscribed recipient',
    })
  })
})
