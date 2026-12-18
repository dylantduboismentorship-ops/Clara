/**
 * Refill tracking: the person tells Clara when they last filled a prescription and how many days it
 * lasts, and Clara works out when it runs out. Clara never contacts the pharmacy itself.
 * The server does the same arithmetic (supabase/migrations/20261218020000_refills_family.sql) to
 * decide when to text.
 */

export type Refill = {
  /** the pharmacy, from the ones linked in setup */
  pharmacyNpi?: string
  /** the "Rx #" printed on the label, so a refill call takes a minute */
  rxNumber?: string
  /** how many days one fill lasts */
  daysSupply: number
  /** YYYY-MM-DD */
  lastFilled: string
  /** refills left on the prescription, if they know */
  refillsLeft?: number | null
  /** YYYY-MM-DD, when they asked the pharmacy for the next fill */
  requestedOn?: string
}

export type RefillStage = 'ok' | 'soon' | 'requested' | 'out'

/** Texts start this many days before a medicine runs out. */
export const HEADS_UP_DAYS = 7

/** Today where the person is, as YYYY-MM-DD. */
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA').format(now)

const toUtc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))

export const addDays = (d: string, n: number) => new Date(toUtc(d) + n * 86400000).toISOString().slice(0, 10)

export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86400000)

export function refillStatus(r: Refill, on = today()) {
  const runsOut = addDays(r.lastFilled, r.daysSupply)
  const daysLeft = daysBetween(on, runsOut)
  const requested = !!r.requestedOn && r.requestedOn >= r.lastFilled
  const stage: RefillStage = requested ? 'requested' : daysLeft < 0 ? 'out' : daysLeft <= HEADS_UP_DAYS ? 'soon' : 'ok'
  return { runsOut, daysLeft, stage, noRefillsLeft: r.refillsLeft === 0 }
}

/** They picked up the next fill: start counting again, and one fewer refill is left. */
export function pickedUp(r: Refill, on = today()): Refill {
  const { requestedOn: _done, ...rest } = r
  return { ...rest, lastFilled: on, refillsLeft: r.refillsLeft == null ? r.refillsLeft : Math.max(0, r.refillsLeft - 1) }
}

export const runsOutWords = (daysLeft: number) =>
  daysLeft <= 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`

export const shortDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
