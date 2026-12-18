/**
 * "Read it to me": Clara's words in her own human voice (made in ElevenLabs, served by
 * /api/clara/voice). When her live face is on screen (liveClara.ts), the same voice goes
 * through it so her lips move with the words. There is no robotic stand-in: until her voice is
 * set up, the read-aloud buttons don't appear (useVoiceReady), and if it can't be reached for
 * a moment, the button says so instead of reading in another voice.
 */
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export const canSpeak = typeof window !== 'undefined' && typeof Audio !== 'undefined'

/** Where the voice goes while Clara's live face is showing: raw 16 kHz audio she lip-syncs to. */
export type VoiceSink = { send: (pcm: Uint8Array) => void; clear: () => void; touch?: () => void }
let sink: VoiceSink | null = null
export function setVoiceSink(s: VoiceSink | null) {
  if (!s && current) stopSpeaking() // her face went away mid-sentence: stop cleanly
  sink = s
}

class NotReady extends Error {}

/* ---------- is her voice set up? ---------- */

export type ClaraStatus = { voice: boolean; live: boolean }
let status: Promise<ClaraStatus> | null = null
const statusListeners = new Set<(s: ClaraStatus) => void>()
let known: ClaraStatus | null = null
function setKnown(s: ClaraStatus) {
  known = s
  statusListeners.forEach((l) => l(s))
}
export function claraStatus(): Promise<ClaraStatus> {
  status ??= fetch('/api/clara/status')
    .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : { voice: false, live: false }))
    .then((s: Partial<ClaraStatus>) => ({ voice: !!s.voice, live: !!s.live }))
    .catch(() => ({ voice: false, live: false }))
    .then((s) => (setKnown(s), s))
  return status
}

/** True once Clara's own voice is confirmed set up; the read-aloud controls show only then. */
export function useVoiceReady(): boolean {
  const [s, setS] = useState(known)
  useEffect(() => {
    statusListeners.add(setS)
    claraStatus()
    return () => void statusListeners.delete(setS)
  }, [])
  return !!s?.voice
}

/* ---------- a reading that didn't work ---------- */

let failedId: string | null = null
const failListeners = new Set<(id: string | null) => void>()
const failed = (id: string | null) => {
  failedId = id
  failListeners.forEach((l) => l(id))
}
/** The piece of text whose reading just failed, so its button can say so. */
export function useVoiceFailed(): string | null {
  const [id, setId] = useState(failedId)
  useEffect(() => {
    failListeners.add(setId)
    return () => void failListeners.delete(setId)
  }, [])
  return id
}

/* ---------- who is speaking ---------- */

let speakingId: string | null = null
const listeners = new Set<(id: string | null) => void>()
const announce = (id: string | null) => {
  speakingId = id
  listeners.forEach((l) => l(id))
}
let current: { id: string; stop: () => void } | null = null

/** Speaks `text`; speaking something else stops the first, and the same thing again stops it. */
export function speak(id: string, text: string) {
  if (!canSpeak) return
  const again = current?.id === id
  stopSpeaking()
  if (again) return

  failed(null)
  const ctl = new AbortController()
  const me = { id, stop: () => ctl.abort() }
  current = me
  announce(id)
  const finish = () => {
    if (current !== me) return
    current = null
    announce(null)
  }

  const parts = pieces(text)
  const run = sink ? throughFace(sink, parts, ctl.signal) : throughPlayer(parts, ctl.signal)
  run.then(finish, (e) => {
    if (ctl.signal.aborted || current !== me) return
    console.warn("Clara's voice:", e)
    finish()
    failed(id)
  })
}

export function stopSpeaking() {
  const c = current
  current = null
  c?.stop()
  sink?.clear()
  player?.pause()
  announce(null)
}

/** Which piece of text is being read aloud right now, if any. */
export function useSpeaking(): string | null {
  const [id, setId] = useState(speakingId)
  useEffect(() => {
    listeners.add(setId)
    return () => void listeners.delete(setId)
  }, [])
  useEffect(() => () => stopSpeaking(), [])
  return id
}

/** Whether Clara is talking right now, without stopping her when the component goes away. */
export function useClaraTalking(): boolean {
  const [id, setId] = useState(speakingId)
  useEffect(() => {
    listeners.add(setId)
    return () => void listeners.delete(setId)
  }, [])
  return id !== null
}

/* ---------- Clara's voice ---------- */

/** Splits text at sentence ends: a short first piece so she starts talking quickly, then bigger ones. */
export function pieces(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  const sentences = clean.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [clean]
  const out: string[] = []
  let buf = ''
  for (const s of sentences) {
    const limit = out.length === 0 ? 220 : 900
    if (buf && (buf + s).length > limit) {
      out.push(buf.trim())
      buf = ''
    }
    buf += s
  }
  if (buf.trim()) out.push(buf.trim())
  // a single enormous sentence still has to fit one request
  return out.flatMap((p) => (p.length <= 2400 ? [p] : (p.match(/.{1,2400}(\s|$)/g) ?? [p]).map((x) => x.trim()).filter(Boolean)))
}

async function voice(text: string, format: 'mp3' | 'pcm', signal: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  const session = supabase ? (await supabase.auth.getSession()).data.session : null
  if (session) headers.authorization = `Bearer ${session.access_token}`
  const res = await fetch('/api/clara/voice', { method: 'POST', headers, body: JSON.stringify({ text, format }), signal })
  const type = res.headers.get('content-type') ?? ''
  if (res.status === 503 || res.status === 404 || (res.ok && !type.startsWith('audio/'))) {
    setKnown({ voice: false, live: known?.live ?? false }) // switched off since the page loaded: hide the buttons
    throw new NotReady()
  }
  if (!res.ok || !res.body) throw new Error(`voice ${res.status}`)
  return res
}

/* One audio element, unlocked by the person's first tap: phones only play sound a page was tapped into. */
let player: HTMLAudioElement | null = null
function getPlayer(): HTMLAudioElement {
  if (!player) {
    player = new Audio()
    player.preload = 'auto'
  }
  return player
}
if (typeof window !== 'undefined' && typeof Audio !== 'undefined') {
  const unlock = () => {
    window.removeEventListener('pointerdown', unlock, true)
    const p = getPlayer()
    if (p.src) return
    p.src = SILENCE()
    p.play().catch(() => {})
  }
  window.addEventListener('pointerdown', unlock, true)
}

async function throughPlayer(parts: string[], signal: AbortSignal) {
  const p = getPlayer()
  const load = (t: string) => voice(t, 'mp3', signal).then((r) => r.blob())
  let next = load(parts[0])
  for (let i = 0; i < parts.length; i++) {
    const blob = await next
    if (i + 1 < parts.length) {
      next = load(parts[i + 1])
      next.catch(() => {}) // looked at when its turn comes
    }
    const url = URL.createObjectURL(blob)
    try {
      await new Promise<void>((resolve, reject) => {
        const off = () => {
          p.onended = p.onerror = null
          signal.removeEventListener('abort', abort)
        }
        const abort = () => {
          off()
          p.pause()
          reject(new DOMException('stopped', 'AbortError'))
        }
        p.onended = () => {
          off()
          resolve()
        }
        p.onerror = () => {
          off()
          reject(new Error('could not play'))
        }
        signal.addEventListener('abort', abort)
        p.src = url
        p.play().catch((e) => {
          off()
          reject(e)
        })
      })
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

const BYTES_PER_SECOND = 32000 // 16-bit samples, 16,000 a second
const CHUNK = 6000

async function throughFace(face: VoiceSink, parts: string[], signal: AbortSignal) {
  let endsAt = 0
  for (const part of parts) {
    const reader = (await voice(part, 'pcm', signal)).body!.getReader()
    let carry: Uint8Array | null = null
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      let bytes: Uint8Array = value
      if (carry) {
        const joined = new Uint8Array(carry.length + bytes.length)
        joined.set(carry)
        joined.set(bytes, carry.length)
        bytes = joined
        carry = null
      }
      const even = bytes.length - (bytes.length % 2) // never split a sample in half
      if (even < bytes.length) carry = bytes.slice(even)
      for (let i = 0; i < even; i += CHUNK) {
        const chunk = bytes.slice(i, Math.min(i + CHUNK, even))
        face.send(chunk)
        face.touch?.()
        endsAt = Math.max(endsAt, performance.now()) + (chunk.length / BYTES_PER_SECOND) * 1000
      }
    }
  }
  // she's still saying what was sent: wait until she finishes (plus the video's small delay)
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, Math.max(0, endsAt - performance.now()) + 600)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('stopped', 'AbortError'))
    })
  })
}

/** A tiny silent WAV, played on the first tap so later sound is allowed. */
function SILENCE(): string {
  const b = new Uint8Array(46)
  const v = new DataView(b.buffer)
  const tag = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  tag(0, 'RIFF')
  v.setUint32(4, 38, true)
  tag(8, 'WAVE')
  tag(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, 8000, true)
  v.setUint32(28, 16000, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  tag(36, 'data')
  v.setUint32(40, 2, true)
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...b))}`
}
