import { BRAND } from './brand'

/** Which alerts a family member can get. Texts never name a doctor, a medicine or a reason for a visit. */
export type FamilyAlert = 'appointments' | 'refills'

export const ALERT_LABELS: Record<FamilyAlert, { short: string; long: string }> = {
  appointments: { short: 'appointments', long: 'A text before each appointment (just the day and time)' },
  refills: { short: 'refills', long: 'A text when a medicine is about to run out, and when the refill is picked up' },
}

export const alertsInWords = (alerts: string[]) => {
  const words = (['appointments', 'refills'] as const).filter((a) => alerts.includes(a)).map((a) => ALERT_LABELS[a].short)
  return words.length ? words.join(' and ') : 'care'
}

export const firstName = (full: string | null | undefined) => full?.trim().split(/\s+/)[0] || null

/** The exact words a family member agrees to on the invite page (US carriers require clear opt-in language). */
export const familySmsConsent = (owner: string, alerts: string[]) =>
  `Yes, ${BRAND.name} can text me reminders from Clara about ${owner}'s ${alertsInWords(alerts)} at this number. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help. Agreeing isn't required for ${owner} to use Clara.`
