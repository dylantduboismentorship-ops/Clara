import { useCallback, useEffect, useRef, useState } from 'react'
import type { CalendarApp, CalendarEvent, ReminderId } from './calendar'
import type { Provider } from './npi'
import type { Med } from './meds/sources'
import { useSession } from './auth'
import { isBlank, loadTeam, saveTeam } from './cloud'

/**
 * Everything the person sets up for Clara: doctors, pharmacies, calendar and reminder
 * choices, contact details and appointments.
 *
 * Always kept on this device too, so the page works instantly. When they're signed in it's
 * also saved to their account (Supabase), which is what lets Clara send reminders.
 */

export type Appointment = CalendarEvent & { providerNpi?: string; reason?: string }

export type Channel = 'text' | 'email' | 'call'

export type CareTeam = {
  where: string
  name: string
  phone: string // +1XXXXXXXXXX
  smsOptIn: boolean
  doctors: Provider[]
  pharmacies: Provider[]
  calendar: CalendarApp | null
  reminders: ReminderId[]
  channels: Channel[]
  appointments: Appointment[]
  meds: Med[]
}

export type SyncState = 'device' | 'loading' | 'saving' | 'saved' | 'error'

const KEY = 'clara.careTeam.v1'
export const EMPTY_TEAM: CareTeam = {
  where: '',
  name: '',
  phone: '',
  smsOptIn: false,
  doctors: [],
  pharmacies: [],
  calendar: null,
  reminders: ['1d', '2h'],
  channels: ['text'],
  appointments: [],
  meds: [],
}

function read(): CareTeam {
  try {
    return { ...EMPTY_TEAM, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return EMPTY_TEAM
  }
}

/** On sign-out, don't leave someone's health details on a shared computer. */
export function clearDeviceCopy() {
  localStorage.removeItem(KEY)
}

export function useCareTeam() {
  const { user } = useSession()
  const [team, setTeam] = useState<CareTeam>(read)
  const [sync, setSync] = useState<SyncState>('device')
  const synced = useRef<CareTeam | null>(null) // what the account holds, as far as we know
  const userId = user?.id

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(team))
  }, [team])

  // Signing in: an account that already has a setup wins; a new one takes this device's setup
  useEffect(() => {
    synced.current = null
    if (!userId) {
      setSync('device')
      return
    }
    let live = true
    setSync('loading')
    loadTeam()
      .then(async (cloud) => {
        if (!live) return
        if (isBlank(cloud)) {
          const local = read()
          await saveTeam(userId, cloud, local)
          synced.current = local
          setTeam(local)
        } else {
          synced.current = cloud
          setTeam(cloud)
        }
        setSync('saved')
      })
      .catch(() => live && setSync('error'))
    return () => {
      live = false
    }
  }, [userId])

  // Changes while signed in: save shortly after the person stops tapping
  useEffect(() => {
    if (!userId || !synced.current || synced.current === team) return
    setSync('saving')
    const timer = setTimeout(() => {
      const prev = synced.current
      saveTeam(userId, prev, team)
        .then(() => {
          synced.current = team
          setSync('saved')
        })
        .catch(() => setSync('error'))
    }, 700)
    return () => clearTimeout(timer)
  }, [team, userId])

  const update = useCallback((patch: Partial<CareTeam> | ((t: CareTeam) => Partial<CareTeam>)) => {
    setTeam((t) => ({ ...t, ...(typeof patch === 'function' ? patch(t) : patch) }))
  }, [])

  return [team, update, { sync, signedIn: !!userId, email: user?.email }] as const
}
