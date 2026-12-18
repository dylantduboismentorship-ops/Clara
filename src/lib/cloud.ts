import type { CalendarApp, ReminderId } from './calendar'
import type { Provider } from './npi'
import type { Appointment, CareTeam, Channel } from './careTeam'
import type { Med } from './meds/sources'
import type { Refill } from './refills'
import { SMS_CONSENT } from './auth'
import { supabase } from './supabase'

/**
 * Moves a person's setup between this device and their account.
 * The mapping functions are pure (and tested); load/save talk to Supabase.
 */

export type ProfileRow = {
  full_name: string | null
  phone: string | null
  sms_opt_in: boolean
  sms_consent_text: string | null
  timezone: string
  calendar_app: CalendarApp | null
  reminder_offsets: ReminderId[]
  channels: Channel[]
  search_area: string | null
}

export type ProviderRow = {
  npi: string
  kind: Provider['kind']
  name: string
  specialty: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  phone: string | null
}

export type AppointmentRow = {
  id: string
  provider_npi: string | null
  title: string
  reason: string | null
  starts_at: string
  duration_min: number
  location: string | null
  notes: string | null
  status: 'scheduled' | 'cancelled' | 'completed'
}

export type MedRow = {
  id: string
  name: string
  ingredients: Med['ingredients']
  dose: string | null
  pharmacy_npi?: string | null
  rx_number?: string | null
  days_supply?: number | null
  last_filled?: string | null
  refills_left?: number | null
  requested_on?: string | null
}

export const medToRow = (m: Med): MedRow => ({
  id: m.id,
  name: m.name,
  ingredients: m.ingredients,
  dose: m.dose?.trim() || null,
  pharmacy_npi: m.refill?.pharmacyNpi || null,
  rx_number: m.refill?.rxNumber?.trim() || null,
  days_supply: m.refill?.daysSupply ?? null,
  last_filled: m.refill?.lastFilled ?? null,
  refills_left: m.refill?.refillsLeft ?? null,
  requested_on: m.refill?.requestedOn ?? null,
})

export function medFromRow(r: MedRow): Med {
  const refill: Refill | undefined =
    r.days_supply && r.last_filled
      ? {
          daysSupply: r.days_supply,
          lastFilled: r.last_filled,
          ...(r.pharmacy_npi ? { pharmacyNpi: r.pharmacy_npi } : {}),
          ...(r.rx_number ? { rxNumber: r.rx_number } : {}),
          ...(r.refills_left != null ? { refillsLeft: r.refills_left } : {}),
          ...(r.requested_on ? { requestedOn: r.requested_on } : {}),
        }
      : undefined
  return { id: r.id, name: r.name, ingredients: r.ingredients ?? [], ...(r.dose ? { dose: r.dose } : {}), ...(refill ? { refill } : {}) }
}

export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'

/* ---------- time zones: appointments are entered as a wall-clock time where the person lives ---------- */

function offsetMs(instant: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(instant))
      .map((p) => [p.type, p.value]),
  )
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
  return asUtc - Math.floor(instant / 1000) * 1000
}

/** "2027-01-14" + "10:00" in America/New_York → "2027-01-14T15:00:00.000Z" */
export function wallClockToUtc(date: string, time: string, timeZone: string): string {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  let t = guess - offsetMs(guess, timeZone)
  t = guess - offsetMs(t, timeZone) // second pass settles daylight-saving edges
  return new Date(t).toISOString()
}

export function utcToWallClock(iso: string, timeZone: string): { date: string; time: string } {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

/* ---------- mapping ---------- */

export function profileFromTeam(t: CareTeam, timeZone: string): ProfileRow {
  const smsOptIn = !!t.phone && t.smsOptIn
  return {
    full_name: t.name.trim() || null,
    phone: t.phone || null,
    sms_opt_in: smsOptIn,
    sms_consent_text: smsOptIn ? SMS_CONSENT : null,
    timezone: timeZone,
    calendar_app: t.calendar,
    reminder_offsets: t.reminders,
    channels: t.channels,
    search_area: t.where.trim() || null,
  }
}

export function providerToRow(p: Provider): ProviderRow {
  return {
    npi: p.npi,
    kind: p.kind,
    name: p.name,
    specialty: p.specialty || null,
    address: p.address || null,
    city: p.city || null,
    state: p.state || null,
    zip: p.zip || null,
    phone: p.phone || null,
  }
}

export function providerFromRow(r: ProviderRow): Provider {
  return {
    npi: r.npi,
    kind: r.kind,
    name: r.name,
    specialty: r.specialty ?? '',
    address: r.address ?? '',
    city: r.city ?? '',
    state: r.state ?? '',
    zip: r.zip ?? '',
    phone: r.phone ?? undefined,
  }
}

export function appointmentToRow(a: Appointment, timeZone: string): AppointmentRow {
  return {
    id: a.id,
    provider_npi: a.providerNpi ?? null,
    title: a.title,
    reason: a.reason || null,
    starts_at: wallClockToUtc(a.date, a.time, timeZone),
    duration_min: a.minutes,
    location: a.location ?? null,
    notes: a.notes ?? null,
    status: 'scheduled',
  }
}

export function appointmentFromRow(r: AppointmentRow, timeZone: string): Appointment {
  return {
    id: r.id,
    providerNpi: r.provider_npi ?? undefined,
    reason: r.reason ?? undefined,
    title: r.title,
    ...utcToWallClock(r.starts_at, timeZone),
    minutes: r.duration_min,
    location: r.location ?? undefined,
    notes: r.notes ?? undefined,
  }
}

export function teamFromRows(profile: ProfileRow, providers: ProviderRow[], appts: AppointmentRow[], meds: MedRow[] = []): CareTeam {
  const all = providers.map(providerFromRow)
  return {
    where: profile.search_area ?? '',
    name: profile.full_name ?? '',
    phone: profile.phone ?? '',
    smsOptIn: profile.sms_opt_in,
    doctors: all.filter((p) => p.kind !== 'pharmacy'),
    pharmacies: all.filter((p) => p.kind === 'pharmacy'),
    calendar: profile.calendar_app,
    reminders: profile.reminder_offsets,
    channels: profile.channels,
    appointments: appts
      .filter((a) => a.status === 'scheduled')
      .map((a) => appointmentFromRow(a, profile.timezone))
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),
    meds: meds.map(medFromRow),
  }
}

/** Does this account hold anything yet? (A brand-new account takes the setup made on this device.) */
export function isBlank(t: CareTeam) {
  return !t.doctors.length && !t.pharmacies.length && !t.appointments.length && !t.meds.length && !t.calendar && !t.phone
}

/** What has to change in the account to go from `prev` to `next`. */
export function diffTeams(prev: CareTeam | null, next: CareTeam, timeZone: string) {
  const provs = (t: CareTeam | null) => new Map([...(t?.doctors ?? []), ...(t?.pharmacies ?? [])].map((p) => [p.npi, p]))
  const appts = (t: CareTeam | null) => new Map((t?.appointments ?? []).map((a) => [a.id, a]))
  const pPrev = provs(prev), pNext = provs(next)
  const aPrev = appts(prev), aNext = appts(next)
  const meds = (t: CareTeam | null) => new Map((t?.meds ?? []).map((m) => [m.id, m]))
  const mPrev = meds(prev), mNext = meds(next)
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)

  const profile = profileFromTeam(next, timeZone)
  return {
    profile: !prev || !same(profileFromTeam(prev, timeZone), profile) ? profile : null,
    upsertProviders: [...pNext.values()].filter((p) => !same(pPrev.get(p.npi), p)).map(providerToRow),
    deleteProviders: [...pPrev.keys()].filter((npi) => !pNext.has(npi)),
    upsertAppointments: [...aNext.values()].filter((a) => !same(aPrev.get(a.id), a)).map((a) => appointmentToRow(a, timeZone)),
    deleteAppointments: [...aPrev.keys()].filter((id) => !aNext.has(id)),
    upsertMeds: [...mNext.values()].filter((m) => !same(mPrev.get(m.id), m)).map(medToRow),
    deleteMeds: [...mPrev.keys()].filter((id) => !mNext.has(id)),
  }
}

/* ---------- Supabase ---------- */

export async function loadTeam(): Promise<CareTeam> {
  if (!supabase) throw new Error('Accounts are not switched on yet.')
  const [profile, providers, appts, meds] = await Promise.all([
    supabase.from('profiles').select('*').single(),
    supabase.from('providers').select('*').order('created_at'),
    supabase.from('appointments').select('*').gte('starts_at', new Date(Date.now() - 86400000).toISOString()).order('starts_at'),
    supabase.from('medications').select('*').order('created_at'),
  ])
  const err = profile.error ?? providers.error ?? appts.error ?? meds.error
  if (err) throw new Error(err.message)
  return teamFromRows(profile.data as ProfileRow, providers.data as ProviderRow[], appts.data as AppointmentRow[], meds.data as MedRow[])
}

export async function saveTeam(userId: string, prev: CareTeam | null, next: CareTeam, timeZone = localTimeZone()) {
  if (!supabase) return
  const d = diffTeams(prev, next, timeZone)
  const results = await Promise.all([
    d.profile && supabase.from('profiles').update(d.profile).eq('id', userId),
    d.upsertProviders.length && supabase.from('providers').upsert(d.upsertProviders.map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,npi' }),
    d.deleteProviders.length && supabase.from('providers').delete().in('npi', d.deleteProviders),
    d.upsertAppointments.length && supabase.from('appointments').upsert(d.upsertAppointments.map((r) => ({ ...r, user_id: userId }))),
    // removing an appointment cancels it, which also cancels its reminders; history is kept
    d.deleteAppointments.length && supabase.from('appointments').update({ status: 'cancelled' }).in('id', d.deleteAppointments),
    d.upsertMeds.length && supabase.from('medications').upsert(d.upsertMeds.map((r) => ({ ...r, user_id: userId }))),
    d.deleteMeds.length && supabase.from('medications').delete().in('id', d.deleteMeds),
  ])
  const failed = results.find((r) => r && r.error)
  if (failed && failed.error) throw new Error(failed.error.message)
}
