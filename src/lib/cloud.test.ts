import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: null, accountsEnabled: false }))

import { EMPTY_TEAM, type CareTeam } from './careTeam'
import { diffTeams, isBlank, profileFromTeam, teamFromRows, utcToWallClock, wallClockToUtc, type ProviderRow } from './cloud'

const NY = 'America/New_York'

describe('time zones', () => {
  it('turns the time someone typed into the right moment, in winter and summer', () => {
    expect(wallClockToUtc('2027-01-14', '10:00', NY)).toBe('2027-01-14T15:00:00.000Z') // EST, UTC-5
    expect(wallClockToUtc('2027-07-14', '10:00', NY)).toBe('2027-07-14T14:00:00.000Z') // EDT, UTC-4
    expect(wallClockToUtc('2027-01-14', '10:00', 'America/Los_Angeles')).toBe('2027-01-14T18:00:00.000Z')
  })

  it('handles the days the clocks change', () => {
    expect(wallClockToUtc('2027-03-14', '09:30', NY)).toBe('2027-03-14T13:30:00.000Z') // spring forward morning
    expect(wallClockToUtc('2027-11-07', '09:30', NY)).toBe('2027-11-07T14:30:00.000Z') // fall back morning
  })

  it('round-trips back to the same date and time', () => {
    for (const [date, time] of [['2027-01-14', '10:00'], ['2027-07-04', '23:45'], ['2027-12-31', '00:15']]) {
      expect(utcToWallClock(wallClockToUtc(date, time, NY), NY)).toEqual({ date, time })
    }
  })
})

const doctor = { npi: '1234567890', kind: 'doctor' as const, name: 'Asha Gandhi, MD', specialty: 'Cardiovascular Disease', address: '1 Tampa General Cir', city: 'Tampa', state: 'FL', zip: '33606', phone: '8135550100' }
const pharmacy = { npi: '1316375868', kind: 'pharmacy' as const, name: 'Walgreens #05451', specialty: 'Pharmacy', address: '315 W Platt St', city: 'Tampa', state: 'FL', zip: '33606' }
const appt = { id: 'a7c1f0e2-0000-4000-8000-000000000001', title: 'Follow-up with Asha Gandhi, MD', date: '2027-01-14', time: '10:00', minutes: 60, providerNpi: doctor.npi, reason: 'Follow-up' }

const team: CareTeam = {
  ...EMPTY_TEAM,
  where: '33606',
  name: 'Pat Lee',
  phone: '+18135550123',
  smsOptIn: true,
  doctors: [doctor],
  pharmacies: [pharmacy],
  calendar: 'apple',
  reminders: ['1d', 'morning'],
  appointments: [appt],
  meds: [{ id: 'm1', name: 'Lipitor', ingredients: [{ rxcui: '83367', name: 'atorvastatin' }], dose: '20 mg at night' }],
}

describe('saving a setup to the account', () => {
  it('saves the text consent wording only when they agreed and gave a number', () => {
    expect(profileFromTeam(team, NY)).toMatchObject({ sms_opt_in: true, phone: '+18135550123', full_name: 'Pat Lee', timezone: NY })
    expect(profileFromTeam(team, NY).sms_consent_text).toMatch(/Reply STOP/)
    expect(profileFromTeam({ ...team, phone: '' }, NY)).toMatchObject({ sms_opt_in: false, sms_consent_text: null })
  })

  it('sends everything the first time', () => {
    const d = diffTeams(null, team, NY)
    expect(d.profile).not.toBeNull()
    expect(d.upsertProviders.map((p) => p.npi)).toEqual([doctor.npi, pharmacy.npi])
    expect(d.upsertAppointments[0]).toMatchObject({ id: appt.id, starts_at: '2027-01-14T15:00:00.000Z', duration_min: 60, status: 'scheduled' })
  })

  it('sends only what changed after that', () => {
    expect(diffTeams(team, { ...team }, NY)).toEqual({ profile: null, upsertProviders: [], deleteProviders: [], upsertAppointments: [], deleteAppointments: [], upsertMeds: [], deleteMeds: [] })

    const moved = { ...team, appointments: [{ ...appt, time: '14:00' }], pharmacies: [] }
    const d = diffTeams(team, moved, NY)
    expect(d.profile).toBeNull()
    expect(d.upsertAppointments.map((a) => a.starts_at)).toEqual(['2027-01-14T19:00:00.000Z'])
    expect(d.deleteProviders).toEqual([pharmacy.npi])
    expect(diffTeams(team, { ...team, appointments: [] }, NY).deleteAppointments).toEqual([appt.id])
    expect(diffTeams(team, { ...team, reminders: ['1w'] }, NY).profile?.reminder_offsets).toEqual(['1w'])
  })
})

describe('loading a setup from the account', () => {
  it('rebuilds the same setup that was saved', () => {
    const d = diffTeams(null, team, NY)
    const rows = d.upsertProviders as ProviderRow[]
    const loaded = teamFromRows(d.profile!, rows, d.upsertAppointments, d.upsertMeds)
    expect(loaded).toEqual({ ...team, doctors: [doctor], pharmacies: [{ ...pharmacy, phone: undefined }] })
  })

  it('leaves out cancelled appointments', () => {
    const d = diffTeams(null, team, NY)
    const loaded = teamFromRows(d.profile!, [], d.upsertAppointments.map((a) => ({ ...a, status: 'cancelled' as const })))
    expect(loaded.appointments).toEqual([])
  })

  it('knows a brand-new account from one that has a setup', () => {
    expect(isBlank(EMPTY_TEAM)).toBe(true)
    expect(isBlank(team)).toBe(false)
    expect(isBlank({ ...EMPTY_TEAM, meds: team.meds })).toBe(false)
  })
})
