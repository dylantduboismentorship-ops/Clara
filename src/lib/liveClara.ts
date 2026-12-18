/**
 * Clara's live, talking face (Simli). One session at a time, shared by every screen of Visit
 * Mode, so she stays "in the room" from the recording through the recap and debrief.
 *
 * Live video is billed by the minute, so the session:
 * - only starts when a Visit Mode screen asks for her, for a signed-in person;
 * - ends when the person leaves Visit Mode;
 * - ends after a few quiet minutes on the recap (but never during a recording).
 * If her face isn't set up, or the connection fails, the screens show her portrait instead and
 * her voice still plays normally.
 */
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { setVoiceSink } from './speak'

export type LiveState = 'off' | 'connecting' | 'live' | 'unavailable'

const QUIET_MINUTES = 5

let state: LiveState = 'off'
let video: HTMLVideoElement | null = null
let audio: HTMLAudioElement | null = null
let client: { stop: () => Promise<void> } | null = null
let holds = 0 // screens (the recording) that need her to stay no matter how quiet it is
let quietTimer: ReturnType<typeof setTimeout> | undefined
let attempt = 0

const listeners = new Set<(s: LiveState) => void>()
function set(s: LiveState) {
  state = s
  listeners.forEach((l) => l(s))
}

export function liveVideo(): HTMLVideoElement | null {
  return video
}

function quietCountdown() {
  clearTimeout(quietTimer)
  if (holds > 0 || state !== 'live') return
  quietTimer = setTimeout(() => endLive(), QUIET_MINUTES * 60_000)
}

/** Starts her live session if it isn't running. Safe to call repeatedly. */
export async function ensureLive(): Promise<void> {
  if (state !== 'off' || !supabase) return
  const mine = ++attempt
  set('connecting') // claim it right away, so two screens asking at once open only one session
  const { data } = await supabase.auth.getSession()
  if (mine !== attempt) return
  if (!data.session) return set('off')
  try {
    const res = await fetch('/api/clara/live', { method: 'POST', headers: { authorization: `Bearer ${data.session.access_token}` } })
    const body = (await res.json().catch(() => ({}))) as { token?: string }
    if (!res.ok || !body.token) throw new Error(`live ${res.status}`)

    const { SimliClient, LogLevel } = await import('simli-client')
    if (mine !== attempt) return // ended while connecting
    video = document.createElement('video')
    video.autoplay = true
    video.playsInline = true
    video.muted = true // her voice comes through the audio element
    video.className = 'h-full w-full object-cover'
    audio = document.createElement('audio')
    audio.autoplay = true
    audio.hidden = true
    document.body.appendChild(audio)

    const c = new SimliClient(body.token, video, audio, null, LogLevel.ERROR)
    client = c
    c.on('start', () => {
      if (mine !== attempt) return
      setVoiceSink({ send: (pcm) => c.sendAudioData(pcm), clear: () => c.ClearBuffer(), touch: quietCountdown })
      set('live')
      quietCountdown()
    })
    c.on('stop', () => mine === attempt && teardown('off'))
    c.on('error', (detail) => {
      console.warn('Clara live:', detail)
      if (mine === attempt) teardown('unavailable')
    })
    await c.start()
  } catch (e) {
    console.warn('Clara live unavailable:', e)
    if (mine === attempt) teardown('unavailable')
  }
}

function teardown(next: LiveState) {
  attempt++
  clearTimeout(quietTimer)
  setVoiceSink(null)
  const c = client
  client = null
  c?.stop().catch(() => {})
  video?.remove()
  audio?.remove()
  video = audio = null
  set(next)
}

/** Ends her live session (leaving Visit Mode, or quiet for too long). */
export function endLive() {
  if (state === 'off') return
  if (state === 'unavailable') return set('off') // try again next time Visit Mode opens
  teardown('off')
}

/** The live state, and starts her session when `want` is true. `hold` keeps her through silence. */
export function useLiveClara(want: boolean, hold = false): LiveState {
  const [s, setS] = useState(state)
  useEffect(() => {
    listeners.add(setS)
    setS(state)
    return () => void listeners.delete(setS)
  }, [])
  useEffect(() => {
    if (!want) return
    ensureLive()
  }, [want])
  useEffect(() => {
    if (!want || !hold) return
    holds++
    clearTimeout(quietTimer)
    return () => {
      holds--
      quietCountdown()
    }
  }, [want, hold])
  return s
}
