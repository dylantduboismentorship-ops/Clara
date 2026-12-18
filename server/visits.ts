/**
 * Visit Mode: Clara listens to a doctor visit (with everyone's okay), then writes a recap and
 * the plan of care, and talks it through with the person.
 *
 * 1. The browser records audio and uploads it to the person's private storage.
 * 2. AssemblyAI turns it into text (Medical Mode, with speakers labeled).
 * 3. Claude writes the recap from only what was said.
 * 4. The audio is deleted, from our storage and from AssemblyAI. The written transcript stays
 *    in the person's account so the debrief can refer back to it.
 *
 * Netlify environment variable: ASSEMBLYAI_API_KEY (assemblyai.com > dashboard > API keys).
 */
import * as z from 'zod/v4'
import { CLARA_RULES, askForJson, ownsPath, type Claude } from './ai'

/* ---------- AssemblyAI ---------- */

const AAI = 'https://api.assemblyai.com/v2/transcript'

export type Utterance = { speaker: string; text: string; start: number; end: number }
type Fetch = typeof fetch

/**
 * Words AssemblyAI should listen for: the person's medicines and doctors' names. Medical Mode
 * already knows medical vocabulary; this helps with names it can't guess.
 */
export function keyterms(words: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of words) {
    const t = w.replace(/<[^>]*>/g, " ").replace(/[^\p{L}\p{N}\s'.-]/gu, ' ').replace(/\s+/g, ' ').trim()
    if (t.length < 3 || t.split(' ').length > 6 || seen.has(t.toLowerCase())) continue
    seen.add(t.toLowerCase())
    out.push(t)
    if (out.length >= 100) break
  }
  return out
}

export async function startTranscript(apiKey: string, audioUrl: string, terms: string[], f: Fetch = fetch): Promise<string> {
  const res = await f(AAI, {
    method: 'POST',
    headers: { authorization: apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      audio_url: audioUrl,
      domain: 'medical-v1', // Medical Mode: drug names, conditions, procedures
      speaker_labels: true, // so Clara can tell the doctor from the patient
      ...(terms.length ? { keyterms_prompt: terms } : {}),
    }),
  })
  const body = (await res.json()) as { id?: string; error?: string }
  if (!res.ok || !body.id) throw new Error(`AssemblyAI would not start: ${body.error ?? res.status}`)
  return body.id
}

export async function waitForTranscript(
  apiKey: string,
  id: string,
  { f = fetch, everyMs = 3000, giveUpMs = 12 * 60_000 }: { f?: Fetch; everyMs?: number; giveUpMs?: number } = {},
): Promise<Utterance[]> {
  const until = Date.now() + giveUpMs
  for (;;) {
    const res = await f(`${AAI}/${id}`, { headers: { authorization: apiKey } })
    const body = (await res.json()) as { status: string; error?: string; utterances?: Utterance[]; text?: string }
    if (body.status === 'completed') {
      if (body.utterances?.length) return body.utterances.map(({ speaker, text, start, end }) => ({ speaker, text, start, end }))
      return body.text ? [{ speaker: 'A', text: body.text, start: 0, end: 0 }] : []
    }
    if (body.status === 'error') throw new Error(`AssemblyAI could not transcribe: ${body.error}`)
    if (Date.now() > until) throw new Error('Transcription took too long')
    await new Promise((r) => setTimeout(r, everyMs))
  }
}

/** Removes the transcript and its audio from AssemblyAI once we have it. */
export async function deleteTranscript(apiKey: string, id: string, f: Fetch = fetch) {
  await f(`${AAI}/${id}`, { method: 'DELETE', headers: { authorization: apiKey } }).catch(() => {})
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const transcriptText = (u: Utterance[]) => u.map((x) => `[${clock(x.start)}] Speaker ${x.speaker}: ${x.text}`).join('\n')

/* ---------- the recap ---------- */

export const Recap = z.object({
  usable: z.boolean().describe('false if the recording has no real visit in it (silence, noise, a few words)'),
  problem: z.string().describe('If not usable: one friendly sentence on what happened. Otherwise empty.'),
  speakers: z
    .array(z.object({ label: z.string(), role: z.string() }))
    .describe('Each speaker label with who they seem to be, e.g. {"label":"A","role":"Doctor"}, {"label":"B","role":"You"}'),
  title: z.string().describe('Short title, e.g. "Cardiology follow-up with Dr. Patel"'),
  summary: z.string().describe('3 to 5 plain sentences: why you went, what the doctor found, what happens next'),
  findings: z.array(z.string()).describe('What the clinician said they found or noticed, in plain words'),
  diagnoses: z
    .array(z.object({ name: z.string(), plain: z.string() }))
    .describe('Only conditions the clinician named out loud, with a plain one-line explanation'),
  medications: z
    .array(
      z.object({
        name: z.string(),
        change: z.enum(['new', 'stop', 'change', 'continue', 'discussed']),
        details: z.string().describe('Dose, timing and instructions exactly as the clinician said them; empty if not said'),
      }),
    )
    .describe('Every medicine mentioned, with what the clinician said to do'),
  tests: z.array(z.object({ name: z.string(), details: z.string() })).describe('Labs, imaging or other tests ordered'),
  referrals: z.array(z.object({ to: z.string(), details: z.string() })),
  follow_up: z.array(z.object({ what: z.string(), when: z.string() })).describe('Return visits and check-ins, with timing as said'),
  plan: z.array(z.string()).describe('The plan of care as numbered to-dos for the person, in the order they should happen, using the clinician\'s instructions'),
  call_if: z.array(z.string()).describe('Warning signs the clinician said to call about or go to the ER for'),
  words: z.array(z.object({ term: z.string(), plain: z.string() })).describe('Medical words used in the visit, explained'),
  open_questions: z.array(z.string()).describe('Things that were unclear, cut off or not answered, phrased as questions to ask the office'),
  debrief_opening: z
    .string()
    .describe("Clara's first chat message after the visit: warm, 3 to 5 short sentences, the main takeaway, and an offer to walk through the plan step by step"),
})
export type Recap = z.infer<typeof Recap>

const RECAP_SYSTEM = `${CLARA_RULES}

Your job right now: the person just finished a medical visit and recorded it with everyone's permission. You'll get the transcript, with speakers labeled A, B, C. Work out who is the clinician and who is the person from what they say.

Write the recap strictly from what was said in the room:
- Attribute instructions to the clinician ("Dr. Patel said to..."). Do not add advice, doses, timelines or warnings that were not said.
- Keep doses, numbers and timing exactly as spoken. If a word was garbled or a number is unclear, put it in open_questions instead of guessing.
- "plan" is the person's to-do list from this visit, in order, written as clear actions ("Pick up the new blood pressure medicine, lisinopril 10 mg, and take one each morning, as Dr. Patel said").
- Speak to the person as "you".`

export function summarizeVisit(claude: Claude, utterances: Utterance[], context: { provider?: string; date: string }): Promise<Recap> {
  const header = [`Visit date: ${context.date}`, context.provider ? `Seeing: ${context.provider}` : ''].filter(Boolean).join('\n')
  return askForJson(claude, {
    system: RECAP_SYSTEM,
    content: [{ type: 'text', text: `${header}\n\nTranscript:\n${transcriptText(utterances)}` }],
    schema: Recap,
    effort: 'high',
  })
}

/* ---------- the debrief chat ---------- */

export function debriefSystem(recap: Recap, utterances: Utterance[], date: string): string {
  return `${CLARA_RULES}

You are now debriefing with the person right after their visit on ${date}, like a friend who sat in the room and took notes. Be warm and practical:
- Help them understand what the clinician said and what they need to do next, one step at a time.
- Answer from the transcript and recap below. When you quote the clinician, say so. If the visit didn't cover something, say that plainly and suggest calling the office or asking at the next visit.
- Check in on how they're feeling about it, briefly, without being sappy.
- Keep replies short: a few sentences or a short list. No headings.

The recap you wrote:
${JSON.stringify(recap)}

The full transcript:
${transcriptText(utterances)}`
}

/* ---------- the job: one recorded visit, start to finish ---------- */

export type VisitRow = {
  id: string
  user_id: string
  status: string
  audio_path: string | null
  provider_name: string | null
  started_at: string
}

export interface VisitStore {
  get(id: string): Promise<VisitRow | null>
  update(id: string, patch: Record<string, unknown>): Promise<void>
  signedAudioUrl(path: string): Promise<string>
  deleteAudio(path: string): Promise<void>
  /** Medicine and doctor names already in the person's account, to help transcription. */
  vocabulary(userId: string): Promise<string[]>
  addMessage(visitId: string, userId: string, role: 'assistant', content: string): Promise<void>
  /** Uses this person's free try if they're on the free plan. False when it's already used. */
  claim(userId: string): Promise<boolean>
  /** Gives the free try back when it didn't produce a recap. */
  refund(userId: string): Promise<void>
}

export const VISIT_LIMIT =
  "You've used your free Visit Mode recap. Upgrade to Individual or Family to keep using Visit Mode. This recording has been deleted."

export const VISIT_FAILURE = "Clara couldn't make a recap from this recording. Your audio has been deleted."

export async function processVisit(
  store: VisitStore,
  claude: () => Claude, // created only when needed, so a missing key still ends in cleanup
  assemblyKey: string | undefined,
  id: string,
  userId: string,
  f: Fetch = fetch,
): Promise<'done' | 'skipped'> {
  const row = await store.get(id)
  if (!row || row.user_id !== userId) throw new Error('Visit not found for this person')
  if (row.status === 'ready' || !row.audio_path) return 'skipped'
  const audio = row.audio_path
  if (!ownsPath(userId, audio)) throw new Error('Visit points at audio outside this person’s folder') // and never delete it

  let transcriptId: string | null = null
  let claimed = false
  try {
    if (!assemblyKey) throw new Error('ASSEMBLYAI_API_KEY is not set in Netlify')
    claimed = await store.claim(userId)
    if (!claimed) {
      await store.update(id, { status: 'failed', error: VISIT_LIMIT })
      return 'done' // the finally block still deletes the audio
    }
    await store.update(id, { status: 'transcribing', error: null })
    const url = await store.signedAudioUrl(audio)
    transcriptId = await startTranscript(assemblyKey, url, keyterms(await store.vocabulary(userId)), f)
    const utterances = await waitForTranscript(assemblyKey, transcriptId, { f })

    await store.update(id, { status: 'summarizing', transcript: utterances })
    const date = new Date(row.started_at).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'America/New_York' })
    const recap = await summarizeVisit(claude(), utterances, { provider: row.provider_name ?? undefined, date })
    if (!recap.usable) {
      await store.update(id, { status: 'failed', error: recap.problem || VISIT_FAILURE })
      await store.refund(userId)
    } else {
      await store.update(id, { status: 'ready', recap })
      await store.addMessage(id, userId, 'assistant', recap.debrief_opening)
    }
  } catch (e) {
    console.error('processVisit failed', id, e)
    await store.update(id, { status: 'failed', error: VISIT_FAILURE })
    if (claimed) await store.refund(userId).catch(() => {})
  } finally {
    // The recording itself is never kept, whatever happened above.
    if (transcriptId && assemblyKey) await deleteTranscript(assemblyKey, transcriptId, f)
    await store.deleteAudio(audio).catch((e) => console.error('could not delete audio', id, e))
    await store.update(id, { audio_path: null }).catch(() => {})
  }
  return 'done'
}
