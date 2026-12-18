/**
 * Records the visit in the browser. Keeps the screen awake (phones stop recording when they
 * lock), shows a live sound level so the person can see Clara is hearing the room, and can
 * pause for private moments.
 */
import { useEffect, useRef, useState } from 'react'

export type RecState = 'idle' | 'starting' | 'recording' | 'paused' | 'stopped'

/** Chrome/Android record WebM, iPhone/Safari records MP4. Both are fine for transcription. */
export function pickAudioType(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const t of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(t)) return t
  }
  return ''
}

export const canRecord = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

export function useRecorder() {
  const [state, setState] = useState<RecState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState('')

  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const stream = useRef<MediaStream | null>(null)
  const audioCtx = useRef<AudioContext | null>(null)
  const wake = useRef<WakeLockSentinel | null>(null)
  const clock = useRef({ total: 0, since: 0 })

  // the timer and sound meter
  useEffect(() => {
    if (state !== 'recording') return
    const t = window.setInterval(() => setSeconds((clock.current.total + Date.now() - clock.current.since) / 1000), 250)
    return () => window.clearInterval(t)
  }, [state])

  // keep the screen on, and get it back if the person switches apps and returns
  useEffect(() => {
    if (state !== 'recording' && state !== 'paused') return
    const grab = async () => {
      try {
        if (document.visibilityState === 'visible' && 'wakeLock' in navigator) wake.current = await navigator.wakeLock.request('screen')
      } catch {
        /* not supported or not allowed: the on-screen tip covers it */
      }
    }
    grab()
    document.addEventListener('visibilitychange', grab)
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('visibilitychange', grab)
      window.removeEventListener('beforeunload', warn)
      wake.current?.release().catch(() => {})
    }
  }, [state])

  useEffect(() => () => cleanup(), [])

  function cleanup() {
    stream.current?.getTracks().forEach((t) => t.stop())
    audioCtx.current?.close().catch(() => {})
    stream.current = null
    audioCtx.current = null
  }

  async function start() {
    setError('')
    setState('starting')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      stream.current = s
      const type = pickAudioType()
      const r = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 })
      chunks.current = []
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
      r.start(10_000) // save a piece every 10 seconds, so a long visit isn't held in one go
      rec.current = r

      // live level meter
      const ctx = new AudioContext()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 512
      ctx.createMediaStreamSource(s).connect(analyser)
      audioCtx.current = ctx
      const buf = new Uint8Array(analyser.fftSize)
      const loop = () => {
        if (!audioCtx.current) return
        analyser.getByteTimeDomainData(buf)
        let peak = 0
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128))
        setLevel(Math.min(1, peak / 64))
        requestAnimationFrame(loop)
      }
      loop()

      clock.current = { total: 0, since: Date.now() }
      setSeconds(0)
      setState('recording')
    } catch (e) {
      cleanup()
      setState('idle')
      setError(
        (e as DOMException)?.name === 'NotAllowedError'
          ? 'Clara needs permission to use your microphone. Allow it in your browser settings, then try again.'
          : "Clara couldn't reach your microphone. Check that no other app is using it, then try again.",
      )
    }
  }

  function pause() {
    if (rec.current?.state !== 'recording') return
    rec.current.pause()
    clock.current.total += Date.now() - clock.current.since
    setLevel(0)
    setState('paused')
  }

  function resume() {
    if (rec.current?.state !== 'paused') return
    rec.current.resume()
    clock.current.since = Date.now()
    setState('recording')
  }

  /** Ends the recording and hands back the audio and its length in seconds. */
  function stop(): Promise<{ audio: Blob; seconds: number }> {
    return new Promise((resolve, reject) => {
      const r = rec.current
      if (!r) return reject(new Error('Not recording'))
      if (r.state === 'recording') clock.current.total += Date.now() - clock.current.since
      r.onstop = () => {
        const audio = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' })
        cleanup()
        setState('stopped')
        resolve({ audio, seconds: clock.current.total / 1000 })
      }
      r.stop()
    })
  }

  function discard() {
    if (rec.current && rec.current.state !== 'inactive') {
      rec.current.onstop = null
      rec.current.stop()
    }
    chunks.current = []
    cleanup()
    setState('idle')
    setSeconds(0)
  }

  return { state, seconds, level, error, start, pause, resume, stop, discard }
}

export const mmss = (s: number) => {
  const t = Math.floor(s)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const sec = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
