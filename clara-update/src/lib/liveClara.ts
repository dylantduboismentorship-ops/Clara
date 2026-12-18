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
 *
 * Her video goes on the page (under her portrait) as soon as it exists, not only once she's live:
 * Safari won't play a muted video that isn't on screen, and Simli waits for the first frame to
 * play before it says she's live. A failed connection is reported to the server log, with why.
 */
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { setVoiceSink } from './speak'

export type LiveState = 'off' | 'connecting' | 'live' | 'unavailable'

const QUIET_MINUTES = 5
/** Give up and show her portrait if she isn't live by then (Simli itself keeps retrying for minutes) */
const JOIN_SECONDS = 30

let state: LiveState = 'off'
let video: HTMLVideoElement | null = null
let audio: HTMLAudioElement | null = null
let client: { stop: () => Promise<void> } | null = null
let holds = 0 // screens (the recording) that need her to stay no matter how quiet it is
let quietTimer: ReturnType<typeof setTimeout> | undefined
let attempt = 0
let joinTimer: ReturnType<typeof setTimeout> | undefined

const videoListeners = new Set<(v: HTMLVideoElement | null) => void>()
function setVideo(v: HTMLVideoElement | null) {
  video = v
  videoListeners.forEach((l) => l(v))
}

/** Tells the server log why her face didn't come up, so it can be fixed. Never blocks anything. */
function report(token: string, failed: string, steps: string[]) {
  fetch('/api/clara/live', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ failed: failed.slice(0, 300), steps: steps.slice(-8), browser: navigator.userAgent.slice(0, 200) }),
  }).catch(() => {})
}

const listeners = new Set<(s: LiveState) => void>()
function set(s: LiveState) {
  state = s
  listeners.forEach((l) => l(s))
}

export function liveVideo(): HTMLVideoElement | null {
  return video
}

/** Her video element while she's connecting or live (null otherwise), for a screen to show. */
export function useLiveVideo(): HTMLVideoElement | null {
  const [v, setV] = useState(video)
  useEffect(() => {
    videoListeners.add(setV)
    setV(video)
    return () => void videoListeners.delete(setV)
  }, [])
  return v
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
  const token = data.session.access_token
  const steps: string[] = []
  const fail = (why: string) => {
    if (mine !== attempt) return
    console.warn('Clara live unavailable:', why)
    report(token, why, steps)
    teardown('unavailable')
  }
  try {
    const res = await fetch('/api/clara/live', { method: 'POST', headers: { authorization: `Bearer ${token}` } })
    const body = (await res.json().catch(() => ({}))) as { token?: string }
    if (!res.ok || !body.token) throw new Error(`live ${res.status}`)
    steps.push('pass')

    const { SimliClient, LogLevel } = await import('simli-client')
    if (mine !== attempt) return // ended while connecting
    const v = document.createElement('video')
    v.autoplay = true
    v.playsInline = true
    v.muted = true // her voice comes through the audio element
    v.setAttribute('playsinline', '')
    v.setAttribute('muted', '')
    v.className = 'h-full w-full object-cover'
    setVideo(v) // the screen puts it on the page right away, under her portrait
    audio = document.createElement('audio')
    audio.autoplay = true
    audio.hidden = true
    document.body.appendChild(audio)

    const c = new SimliClient(body.token, v, audio, null, LogLevel.ERROR)
    client = c
    c.on('connection_info', () => steps.push('room'))
    c.on('startup_error', (m) => steps.push(`retry: ${m}`))
    joinTimer = setTimeout(() => fail(`no video after ${JOIN_SECONDS}s`), JOIN_SECONDS * 1000)
    c.on('start', () => {
      if (mine !== attempt) return
      clearTimeout(joinTimer)
      setVoiceSink({ send: (pcm) => c.sendAudioData(pcm), clear: () => c.ClearBuffer(), touch: quietCountdown })
      set('live')
      quietCountdown()
    })
    c.on('stop', () => mine === attempt && teardown('off'))
    c.on('error', (detail) => fail(`simli: ${detail}`))
    await c.start()
  } catch (e) {
    fail(String(e instanceof Error ? e.message : e))
  }
}

function teardown(next: LiveState) {
  attempt++
  clearTimeout(quietTimer)
  clearTimeout(joinTimer)
  setVoiceSink(null)
  const c = client
  client = null
  c?.stop().catch(() => {})
  video?.remove()
  audio?.remove()
  audio = null
  setVideo(null)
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
