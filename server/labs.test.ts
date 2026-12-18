import { describe, expect, it } from 'vitest'
import { ClaraDeclined, MODEL, type Claude } from './ai'
import { FRIENDLY_FAILURE, LAB_LIMIT, labContent, processLab, type LabReport, type LabRow, type LabStore } from './labs'

const REPORT: LabReport = {
  readable: true,
  problem: '',
  lab: 'Labcorp',
  collected_on: '2026-12-01',
  ordered_by: 'Dr. Patel',
  overview: 'This is a basic metabolic panel. The lab flagged one result.',
  call_today: [],
  results: [
    {
      panel: 'Basic Metabolic Panel',
      test: 'Glucose',
      value: '112',
      unit: 'mg/dL',
      range: '70-99',
      flag: 'high',
      measures: 'The sugar in your blood.',
      meaning: 'A higher number can be linked to eating before the test, stress or other things. Your doctor will read it with your history.',
    },
  ],
  questions: ['Should I repeat this test fasting?'],
}

/** A stand-in for Claude that records what it was asked. */
function fakeClaude(reply: Partial<{ parsed_output: unknown; stop_reason: string }>) {
  const calls: Record<string, unknown>[] = []
  const claude = {
    beta: {
      messages: {
        parse: async (params: Record<string, unknown>) => {
          calls.push(params)
          return { stop_reason: 'end_turn', stop_details: null, parsed_output: null, ...reply }
        },
      },
    },
  } as unknown as Claude
  return { claude, calls }
}

function memoryStore(row: LabRow, freeLeft = 1) {
  const updates: Record<string, unknown>[] = []
  const tries = { left: freeLeft }
  const store: LabStore = {
    get: async (id) => (id === row.id ? { ...row } : null),
    update: async (_id, patch) => {
      updates.push(patch)
      Object.assign(row, patch)
    },
    download: async (path) => ({
      bytes: new TextEncoder().encode(`file:${path}`),
      mediaType: path.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
    }),
    claim: async () => (tries.left > 0 ? (tries.left--, true) : false),
    refund: async () => void tries.left++,
  }
  return { store, updates, row, tries }
}

const U = 'user-1'
const row = (files = [`${U}/a.pdf`]): LabRow => ({ id: 'lab-1', user_id: U, status: 'uploaded', files })

describe('reading a lab report', () => {
  it('sends a PDF as a document, and page photos as images in order', () => {
    const pdf = labContent([{ bytes: new Uint8Array([1, 2]), mediaType: 'application/pdf' }])
    expect(pdf[0]).toMatchObject({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'AQI=' } })

    const photos = labContent([
      { bytes: new Uint8Array([1]), mediaType: 'image/jpeg' },
      { bytes: new Uint8Array([2]), mediaType: 'image/png' },
    ])
    expect(photos.map((b) => b.type)).toEqual(['image', 'image', 'text'])
    expect(photos[2]).toMatchObject({ text: expect.stringContaining('2 files are pages of the same report') })
    expect(() => labContent([{ bytes: new Uint8Array(), mediaType: 'application/zip' }])).toThrow(/Unsupported/)
  })

  it('asks Claude Opus 5.5 for structured JSON with the safety fallback on, and saves the explanation', async () => {
    const { claude, calls } = fakeClaude({ parsed_output: REPORT })
    const m = memoryStore(row())
    expect(await processLab(m.store, () => claude, 'lab-1', U)).toBe('done')

    expect(calls[0]).toMatchObject({
      model: MODEL,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: expect.objectContaining({ type: 'json_schema' }) },
    })
    expect(String(calls[0].system)).toMatch(/Never diagnose/)
    expect(m.updates.map((u) => u.status)).toEqual(['reading', 'ready'])
    expect(m.row).toMatchObject({ status: 'ready', lab: 'Labcorp', collected_on: '2026-12-01', report: REPORT })
  })

  it("tells the person how to retake it when the upload isn't a readable lab report", async () => {
    const { claude } = fakeClaude({ parsed_output: { ...REPORT, readable: false, problem: 'The photo is too blurry. Try again in good light.', results: [] } })
    const m = memoryStore(row([`${U}/p1.jpg`]))
    await processLab(m.store, () => claude, 'lab-1', U)
    expect(m.row).toMatchObject({ status: 'failed', error: 'The photo is too blurry. Try again in good light.' })
  })

  it('fails gently when Claude declines, the key is missing, or the answer is cut off', async () => {
    for (const make of [
      () => fakeClaude({ stop_reason: 'refusal' }).claude,
      () => fakeClaude({ stop_reason: 'max_tokens' }).claude,
      () => {
        throw new Error('ANTHROPIC_API_KEY is not set in Netlify')
      },
    ]) {
      const m = memoryStore(row())
      await processLab(m.store, make, 'lab-1', U)
      expect(m.row).toMatchObject({ status: 'failed', error: FRIENDLY_FAILURE })
    }
    expect(new ClaraDeclined('x')).toBeInstanceOf(Error)
  })

  it("won't touch someone else's report, and won't redo a finished one", async () => {
    const { claude, calls } = fakeClaude({ parsed_output: REPORT })
    await expect(processLab(memoryStore(row()).store, () => claude, 'lab-1', 'someone-else')).rejects.toThrow(/not found/)
    const foreign = memoryStore(row(['someone-else/a.pdf']))
    await expect(processLab(foreign.store, () => claude, 'lab-1', U)).rejects.toThrow(/outside/)
    const done = memoryStore({ ...row(), status: 'ready' })
    expect(await processLab(done.store, () => claude, 'lab-1', U)).toBe('skipped')
    expect(calls).toHaveLength(0)
  })
})

describe('free plan', () => {
  it('uses the free try on a result, and turns the next one away without calling Claude', async () => {
    const { claude, calls } = fakeClaude({ parsed_output: REPORT })
    const m = memoryStore(row())
    await processLab(m.store, () => claude, 'lab-1', U)
    expect(m.tries.left).toBe(0)

    const next = memoryStore({ ...row(), id: 'lab-1', status: 'uploaded' }, 0)
    await processLab(next.store, () => claude, 'lab-1', U)
    expect(next.row).toMatchObject({ status: 'failed', error: LAB_LIMIT })
    expect(calls).toHaveLength(1)
  })

  it('gives the try back when the report could not be read', async () => {
    const unreadable = memoryStore(row())
    await processLab(unreadable.store, () => fakeClaude({ parsed_output: { ...REPORT, readable: false } }).claude, 'lab-1', U)
    expect(unreadable.tries.left).toBe(1)
    const broken = memoryStore(row())
    await processLab(broken.store, () => fakeClaude({ stop_reason: 'refusal' }).claude, 'lab-1', U)
    expect(broken.tries.left).toBe(1)
  })
})

describe('the browser and server agree on the shapes', () => {
  it('lab report and recap types match src/lib/healthTypes.ts', async () => {
    const { expectTypeOf } = await import('vitest')
    type ClientLab = import('../src/lib/healthTypes').LabReport
    type ClientRecap = import('../src/lib/healthTypes').Recap
    expectTypeOf<LabReport>().toEqualTypeOf<ClientLab>()
    expectTypeOf<import('./visits').Recap>().toEqualTypeOf<ClientRecap>()
  })
})
