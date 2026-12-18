/**
 * Lab results: Clara reads an uploaded report (PDF from a patient portal, or photos of the
 * printout) from LabCorp, Quest, a hospital or anywhere else, and explains it in plain English.
 *
 * Explains, never diagnoses: every flag and range comes from the lab's own report.
 */
import * as z from 'zod/v4'
import { CLARA_RULES, askForJson, ownsPath, type Claude, type Content } from './ai'

export const LabReport = z.object({
  readable: z.boolean().describe('false if this is not a lab report, or too blurry or cut off to read'),
  problem: z.string().describe('If not readable: one friendly sentence on why and how to retake it. Otherwise empty.'),
  lab: z.string().describe('Lab or hospital name as printed, e.g. "Labcorp", "Quest Diagnostics". Empty if not shown.'),
  collected_on: z.string().describe('Collection date as YYYY-MM-DD, or empty if not shown'),
  ordered_by: z.string().describe('Ordering clinician as printed, or empty'),
  overview: z.string().describe('2 to 4 plain sentences: what was tested and how many results the lab flagged. No diagnosis.'),
  call_today: z
    .array(z.string())
    .describe('One sentence per result the LAB marked critical, panic or "call" (not merely high/low). Empty if none.'),
  results: z.array(
    z.object({
      panel: z.string().describe('Panel name as printed, e.g. "Comprehensive Metabolic Panel", or "Other"'),
      test: z.string().describe('Test name in plain words, with the printed abbreviation in parentheses if different'),
      value: z.string().describe('Result exactly as printed'),
      unit: z.string(),
      range: z.string().describe("The lab's own reference range exactly as printed, or empty if none is printed"),
      flag: z
        .enum(['critical', 'high', 'low', 'abnormal', 'normal', 'none'])
        .describe("Only the lab's own flag. 'none' when the report gives no range or flag. Never infer one yourself."),
      measures: z.string().describe('One or two plain sentences on what this test measures and why it is commonly checked'),
      meaning: z
        .string()
        .describe(
          'Only if flagged: one or two sentences on what a result like this can generally be linked to, using "can" language, ending with the fact that their doctor will read it with their history. Empty if not flagged.',
        ),
    }),
  ),
  questions: z.array(z.string()).describe('3 to 6 short questions the person could ask their doctor about these results'),
})
export type LabReport = z.infer<typeof LabReport>

const SYSTEM = `${CLARA_RULES}

Your job right now: read the lab report the person uploaded and explain it.
- Copy every result's value, unit and reference range exactly as printed. Include every result, in the report's order, grouped by panel.
- Use only the lab's own flags (H, L, A, critical, panic, out-of-range columns). If a result has no printed range or flag, use "none". Do not compare values to ranges you know from elsewhere.
- For flagged results, "meaning" may say what a result like this can generally be linked to, with several possibilities and "can" language, never naming one as the person's cause.
- If a value is marked critical or panic by the lab, add it to call_today as: "The lab marked your [test] as critical. Call your doctor's office today, or 911 if you feel very unwell."
- If the upload is not a lab report or can't be read, set readable to false, explain in "problem", and leave the rest empty.`

export type LabFile = { bytes: Uint8Array; mediaType: string }

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
type ImageType = (typeof IMAGE_TYPES)[number]

/** The request content: the report itself (PDF or page photos), then the ask. */
export function labContent(files: LabFile[]): Content {
  const blocks: Content = files.map((f) => {
    const data = Buffer.from(f.bytes).toString('base64')
    if (f.mediaType === 'application/pdf') {
      return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
    }
    if (!IMAGE_TYPES.includes(f.mediaType as ImageType)) throw new Error(`Unsupported file type: ${f.mediaType}`)
    return { type: 'image', source: { type: 'base64', media_type: f.mediaType as ImageType, data } }
  })
  const pages = files.length > 1 ? ` These ${files.length} files are pages of the same report, in order.` : ''
  blocks.push({ type: 'text', text: `Here are my lab results.${pages} Please explain them.` })
  return blocks
}

export function explainLab(claude: Claude, files: LabFile[]): Promise<LabReport> {
  return askForJson(claude, { system: SYSTEM, content: labContent(files), schema: LabReport, effort: 'high' })
}

/* ---------- the job: one uploaded report, start to finish ---------- */

export type LabRow = { id: string; user_id: string; status: string; files: string[] }

/** What the job needs from the database and storage. The Netlify function supplies the real one. */
export interface LabStore {
  get(id: string): Promise<LabRow | null>
  update(id: string, patch: Record<string, unknown>): Promise<void>
  download(path: string): Promise<LabFile>
  /** Uses this person's free try if they're on the free plan. False when it's already used. */
  claim(userId: string): Promise<boolean>
  /** Gives the free try back when it didn't produce a result. */
  refund(userId: string): Promise<void>
}

export const LAB_LIMIT = "You've used your free lab report. Upgrade to Individual or Family to keep using lab results."

export const FRIENDLY_FAILURE = "Clara couldn't read this report. Try a clearer photo or the PDF from your patient portal."

/** Safe to run twice (Netlify retries background jobs): a finished report is left alone. */
export async function processLab(store: LabStore, claude: () => Claude, id: string, userId: string): Promise<'done' | 'skipped'> {
  const row = await store.get(id)
  if (!row || row.user_id !== userId) throw new Error('Report not found for this person')
  if (row.status === 'ready') return 'skipped'
  if (!row.files.every((p) => ownsPath(userId, p))) throw new Error('Report points at files outside this person’s folder')

  // Always claim, even on a retry: the row's status is something the person can edit.
  if (!(await store.claim(userId))) {
    await store.update(id, { status: 'failed', error: LAB_LIMIT })
    return 'done'
  }

  await store.update(id, { status: 'reading', error: null })
  try {
    const files = await Promise.all(row.files.map((p) => store.download(p)))
    const report = await explainLab(claude(), files)
    if (!report.readable) {
      await store.update(id, { status: 'failed', error: report.problem || FRIENDLY_FAILURE, report: null })
      await store.refund(userId)
      return 'done'
    }
    await store.update(id, {
      status: 'ready',
      report,
      lab: report.lab || null,
      collected_on: /^\d{4}-\d{2}-\d{2}$/.test(report.collected_on) ? report.collected_on : null,
    })
    return 'done'
  } catch (e) {
    console.error('processLab failed', id, e)
    await store.update(id, { status: 'failed', error: FRIENDLY_FAILURE })
    await store.refund(userId).catch(() => {})
    return 'done'
  }
}
