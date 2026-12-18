import { describe, expect, it } from 'vitest'
import { composeNotice, decideNotice, runsOutText, type DueNotice } from './notices'

const NOW = new Date('2027-01-13T15:00:00Z') // Wed Jan 13, 10:00 AM in New York
const SITE = 'https://hiclara.netlify.app'
const self: DueNotice = {
  notice_id: 'n1',
  user_id: 'u1',
  family_member_id: null,
  kind: 'refill_week',
  data: { days_left: 6, pharmacy: 'CVS', pharmacy_phone: '813-555-0100' },
  send_at: '2027-01-13T14:58:00Z',
  attempts: 1,
  phone: '+18135550123',
  sms_opt_in: true,
  recipient_name: 'Pat Lee',
  owner_name: 'Pat Lee',
  timezone: 'America/New_York',
  plan: 'individual',
}
const sam: DueNotice = { ...self, family_member_id: 'f1', phone: '+18135550199', recipient_name: 'Sam', plan: 'family' }

describe('refill texts', () => {
  it('link straight to the chain refill page, without naming the medicine', () => {
    expect(composeNotice(self, NOW, SITE)).toBe(
      "Hi Pat, it's Clara from In Your Corner. One of your medicines runs out in about 6 days. Refill at CVS: https://www.cvs.com/content/refill See which one in Clara: https://hiclara.netlify.app/#/medications Reply STOP to stop texts.",
    )
  })

  it('say to call when the pharmacy has no online refill page', () => {
    expect(composeNotice({ ...self, data: { ...self.data, pharmacy: 'Northdale Pharmacy' } }, NOW, SITE)).toBe(
      "Hi Pat, it's Clara from In Your Corner. A refill is coming up: one of your medicines runs out in about 6 days. Open Clara to see which one and call Northdale Pharmacy: https://hiclara.netlify.app/#/medications Reply STOP to stop texts.",
    )
  })

  it('give family the pharmacy to call, still without the medicine', () => {
    expect(composeNotice({ ...sam, kind: 'refill_soon', data: { ...sam.data, days_left: 1 } }, NOW)).toBe(
      "Hi Sam, it's Clara from In Your Corner. Heads-up: one of Pat's medicines runs out tomorrow. Their pharmacy is CVS (813-555-0100). Reply STOP to stop texts.",
    )
  })

  it('say today, tomorrow or about how many days', () => {
    expect([runsOutText(0), runsOutText(1), runsOutText(7)]).toEqual(['today', 'tomorrow', 'in about 7 days'])
  })

  it('let family know when the refill was picked up', () => {
    expect(composeNotice({ ...sam, kind: 'refill_done', data: { pharmacy: 'CVS' } }, NOW)).toBe(
      "Hi Sam, it's Clara from In Your Corner. Good news: Pat picked up a refill at CVS. Reply STOP to stop texts.",
    )
  })
})

describe('family texts', () => {
  it('copy appointment reminders with only the day and time', () => {
    const n: DueNotice = { ...sam, kind: 'appointment', data: { starts_at: '2027-01-14T15:00:00Z' } }
    expect(decideNotice(n, NOW)).toEqual({
      status: 'send',
      to: '+18135550199',
      body: "Hi Sam, it's Clara from In Your Corner. Reminder: Pat has an appointment tomorrow at 10:00 AM. Reply STOP to stop texts.",
    })
  })

  it('welcome a new family member with the carrier-required wording', () => {
    expect(composeNotice({ ...sam, kind: 'family_welcome', data: { alerts: ['appointments', 'refills'] } }, NOW)).toBe(
      "Hi Sam, you're signed up for texts from Clara at In Your Corner about Pat's appointments and refills. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.",
    )
  })
})

describe('whether to send', () => {
  it('sends refill texts on paid plans only, and family texts on Family only', () => {
    expect(decideNotice(self, NOW).status).toBe('send')
    expect(decideNotice({ ...self, plan: 'free' }, NOW)).toEqual({ status: 'skipped', reason: 'refill texts need a paid plan' })
    expect(decideNotice({ ...sam, plan: 'individual' }, NOW)).toEqual({ status: 'skipped', reason: 'family alerts need the Family plan' })
  })

  it('respects missing numbers and texts people never agreed to', () => {
    expect(decideNotice({ ...sam, phone: null }, NOW).status).toBe('skipped')
    expect(decideNotice({ ...sam, sms_opt_in: false }, NOW)).toEqual({ status: 'skipped', reason: 'has not agreed to texts' })
  })

  it("doesn't send stale texts", () => {
    expect(decideNotice({ ...self, send_at: '2027-01-12T15:00:00Z' }, NOW).status).toBe('missed')
    const appt: DueNotice = { ...sam, kind: 'appointment', data: { starts_at: '2027-01-13T14:00:00Z' } }
    expect(decideNotice(appt, NOW)).toEqual({ status: 'missed', reason: 'appointment already started' })
    expect(decideNotice({ ...appt, data: { starts_at: '2027-01-14T15:00:00Z' }, send_at: '2027-01-13T14:00:00Z' }, NOW).status).toBe('missed')
  })
})
