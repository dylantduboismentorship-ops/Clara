/**
 * Lab reports and recorded visits, in the signed-in person's account.
 * Files go straight to their private storage folder; the heavy lifting happens in the
 * Netlify functions (server/labs.ts, server/visits.ts), and this side watches for the result.
 */
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { ChatLine, LabRecord, VisitRecord } from './healthTypes'

const BUCKET = 'health-files'

function db() {
  if (!supabase) throw new Error('Accounts are not switched on yet.')
  return supabase
}

async function session() {
  const { data } = await db().auth.getSession()
  if (!data.session) throw new Error('Please sign in again.')
  return data.session
}

const ok = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data
}

async function startJob(path: string, id: string) {
  const s = await session()
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${s.access_token}` },
    body: JSON.stringify({ id }),
  })
  if (!res.ok && res.status !== 202) throw new Error("Clara couldn't start on this. Please try again.")
}

/* ---------- files ---------- */

export const MAX_PDF_BYTES = 20 * 1024 * 1024
export const MAX_PHOTOS = 8

/** Phone photos are big: shrink to 2000px on the long side as a JPEG. Plenty for reading a lab printout. */
export async function shrinkPhoto(file: File, maxSide = 2000): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that photo'))), 'image/jpeg', 0.85))
}

/** Checks the picked files before anything is uploaded. Returns a friendly problem, or null. */
export function checkLabFiles(files: File[]): string | null {
  if (!files.length) return 'Pick a PDF or photos of your results.'
  const pdfs = files.filter((f) => f.type === 'application/pdf')
  const photos = files.filter((f) => f.type.startsWith('image/'))
  if (pdfs.length + photos.length !== files.length) return 'Clara can read PDFs and photos (JPG, PNG, HEIC).'
  if (pdfs.length > 1 || (pdfs.length && photos.length)) return 'Upload one PDF, or photos of the pages, one report at a time.'
  if (pdfs[0] && pdfs[0].size > MAX_PDF_BYTES) return 'That PDF is over 20 MB. Try downloading it again from your patient portal.'
  if (photos.length > MAX_PHOTOS) return `Up to ${MAX_PHOTOS} photos per report.`
  return null
}

/* ---------- lab reports ---------- */

const LAB_FIELDS = 'id, status, files, report, lab, collected_on, error, created_at'

export async function uploadLab(files: File[], onStep?: (s: string) => void): Promise<string> {
  const s = await session()
  const id = crypto.randomUUID()
  const paths: string[] = []
  for (const [i, f] of files.entries()) {
    onStep?.(files.length > 1 ? `Uploading page ${i + 1} of ${files.length}…` : 'Uploading…')
    const isPdf = f.type === 'application/pdf'
    const body = isPdf ? f : await shrinkPhoto(f)
    const path = `${s.user.id}/labs/${id}/${i + 1}.${isPdf ? 'pdf' : 'jpg'}`
    ok(await db().storage.from(BUCKET).upload(path, body, { contentType: isPdf ? 'application/pdf' : 'image/jpeg' }), 'Upload')
    paths.push(path)
  }
  ok(await db().from('lab_reports').insert({ id, files: paths }), 'Save')
  onStep?.('Clara is reading your report…')
  await startJob('/api/labs/process', id)
  return id
}

export async function listLabs(): Promise<LabRecord[]> {
  return ok(await db().from('lab_reports').select(LAB_FIELDS).order('created_at', { ascending: false }).limit(50), 'Load') as LabRecord[]
}

export async function getLab(id: string): Promise<LabRecord | null> {
  return ok(await db().from('lab_reports').select(LAB_FIELDS).eq('id', id).maybeSingle(), 'Load') as LabRecord | null
}

export async function deleteLab(lab: LabRecord) {
  await db().storage.from(BUCKET).remove(lab.files)
  ok(await db().from('lab_reports').delete().eq('id', lab.id), 'Delete')
}

/* ---------- visits ---------- */

const VISIT_FIELDS = 'id, status, provider_name, started_at, duration_seconds, recap, checked, error'

export async function createVisit(provider: { name?: string; npi?: string }): Promise<string> {
  // consent_at records the moment the person confirmed everyone in the room agreed to recording
  const row = ok(
    await db()
      .from('visits')
      .insert({ provider_name: provider.name?.trim() || null, provider_npi: provider.npi || null, consent_at: new Date().toISOString() })
      .select('id')
      .single(),
    'Start visit',
  ) as { id: string }
  return row.id
}

export async function finishVisit(id: string, audio: Blob, seconds: number, onStep?: (s: string) => void) {
  const s = await session()
  const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm'
  const path = `${s.user.id}/visits/${id}.${ext}`
  onStep?.('Saving the recording…')
  ok(await db().storage.from(BUCKET).upload(path, audio, { contentType: audio.type.split(';')[0] || 'audio/webm' }), 'Upload')
  ok(await db().from('visits').update({ status: 'uploaded', audio_path: path, duration_seconds: Math.round(seconds) }).eq('id', id), 'Save')
  await startJob('/api/visits/process', id)
}

export async function listVisits(): Promise<VisitRecord[]> {
  return ok(
    await db().from('visits').select(VISIT_FIELDS).neq('status', 'recording').order('started_at', { ascending: false }).limit(50),
    'Load',
  ) as VisitRecord[]
}

export async function getVisit(id: string): Promise<VisitRecord | null> {
  return ok(await db().from('visits').select(VISIT_FIELDS).eq('id', id).maybeSingle(), 'Load') as VisitRecord | null
}

export async function setChecked(id: string, checked: string[]) {
  ok(await db().from('visits').update({ checked }).eq('id', id), 'Save')
}

export async function deleteVisit(id: string) {
  ok(await db().from('visits').delete().eq('id', id), 'Delete')
}

export async function visitMessages(visitId: string): Promise<ChatLine[]> {
  return ok(
    await db().from('visit_messages').select('role, content').eq('visit_id', visitId).order('created_at', { ascending: true }),
    'Load',
  ) as ChatLine[]
}

/** Sends a debrief message; Clara's reply arrives a few words at a time through onText. */
export async function sendDebrief(visitId: string, message: string, onText: (soFar: string) => void): Promise<string> {
  const s = await session()
  const res = await fetch('/api/visits/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${s.access_token}` },
    body: JSON.stringify({ visitId, message }),
  })
  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(err?.error ?? "Clara couldn't answer just now. Please try again.")
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    text += decoder.decode(value, { stream: true })
    onText(text)
  }
  return text
}

/* ---------- watching a job finish ---------- */

/**
 * Re-checks a record every few seconds until `isDone` says so. Gives up after `maxMs`
 * (the server's own limit is 15 minutes).
 */
export function useWatch<T>(load: (() => Promise<T | null>) | null, isDone: (t: T) => boolean, everyMs = 3000, maxMs = 16 * 60_000) {
  const [value, setValue] = useState<T | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  useEffect(() => {
    if (!load) return
    let live = true
    let timer: number | undefined
    const started = Date.now()
    setTimedOut(false)
    const tick = async () => {
      try {
        const v = await load()
        if (!live) return
        setValue(v)
        if (v && isDone(v)) return
      } catch {
        /* keep trying; a dropped connection shouldn't end the wait */
      }
      if (Date.now() - started > maxMs) return setTimedOut(true)
      timer = window.setTimeout(tick, everyMs)
    }
    tick()
    return () => {
      live = false
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])
  return { value, timedOut }
}

/* ---------- plan and free tries ---------- */

/** Everyone gets this many free lab reports and free visit recaps. Matches claim_try in the database. */
export const FREE_TRIES = 1

export type Allowance = { paid: boolean; labsLeft: number; visitsLeft: number }

/** What this person can still do. Null if it can't be read; the server has the final say anyway. */
export async function getAllowance(): Promise<Allowance | null> {
  const s = await session()
  const { data, error } = await db().from('profiles').select('plan, free_labs_used, free_visits_used').eq('id', s.user.id).maybeSingle()
  if (error || !data) return null
  const p = data as { plan: string; free_labs_used: number; free_visits_used: number }
  return {
    paid: p.plan !== 'free',
    labsLeft: Math.max(0, FREE_TRIES - p.free_labs_used),
    visitsLeft: Math.max(0, FREE_TRIES - p.free_visits_used),
  }
}

/** Re-reads the allowance whenever `refresh` changes (e.g. after coming back from a report). */
export function useAllowance(refresh: unknown): Allowance | null {
  const [a, setA] = useState<Allowance | null>(null)
  useEffect(() => {
    let live = true
    getAllowance()
      .then((v) => live && setA(v))
      .catch(() => live && setA(null))
    return () => {
      live = false
    }
  }, [refresh])
  return a
}
