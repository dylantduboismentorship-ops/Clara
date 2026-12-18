import { describe, expect, it } from 'vitest'
import type { Claude } from './ai'
import { debriefMessages, KEEP_TURNS } from './debrief'
import {
  VISIT_FAILURE,
  VISIT_LIMIT,
  debriefSystem,
  keyterms,
  processVisit,
  transcriptText,
  waitForTranscript,
  type Recap,
  type VisitRow,
  type VisitStore,
} from './visits'

const RECAP: Recap = {
  usable: true,
  problem: '',
  speakers: [
    { label: 'A', role: 'Doctor' },
    { label: 'B', role: 'You' },
  ],
  title: 'Follow-up with Dr. Patel',
  summary: 'Your blood pressure is still high, so Dr. Patel started a new medicine.',
  findings: ['Blood pressure 150 over 95'],
  diagnoses: [{ name: 'Hypertension', plain: 'High blood pressure' }],
  medications: [{ name: 'Lisinopril', change: 'new', details: '10 mg once each morning' }],
  tests: [{ name: 'Basic metabolic panel', details: 'In two weeks' }],
  referrals: [],
  follow_up: [{ what: 'Blood pressure check', when: 'In one month' }],
  plan: ['Pick up lisinopril and take 10 mg each morning'],
  call_if: ['Swelling of the lips or face'],
  words: [{ term: 'Hypertension', plain: 'High blood pressure' }],
  open_questions: [],
  debrief_opening: "That went well. The big change is a new blood pressure medicine. Want me to walk you through the plan?",
}

const UTTERANCES = [
  { speaker: 'A', text: "Your pressure's 150 over 95 today.", start: 4000, end: 7000 },
  { speaker: 'B', text: 'Is that bad?', start: 65_000, end: 66_000 },
]

/** A fake AssemblyAI that answers like the real one, and remembers what it was asked. */
function fakeAssembly(statuses: string[], opts: { failStart?: boolean } = {}) {
  const calls: { method: string; url: string; body?: Record<string, unknown> }[] = []
  let polls = 0
  const f = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    if (method === 'POST') {
      return Response.json(opts.failStart ? { error: 'bad audio' } : { id: 'tr_1' }, { status: opts.failStart ? 400 : 200 })
    }
    if (method === 'DELETE') return Response.json({})
    const status = statuses[Math.min(polls++, statuses.length - 1)]
    return Response.json({ status, utterances: status === 'completed' ? UTTERANCES : undefined, error: status === 'error' ? 'no speech' : undefined })
  }) as typeof fetch
  return { f, calls }
}

function fakeClaude(parsed: unknown) {
  const calls: Record<string, unknown>[] = []
  const claude = {
    beta: { messages: { parse: async (p: Record<string, unknown>) => (calls.push(p), { stop_reason: 'end_turn', parsed_output: parsed }) } },
  } as unknown as Claude
  return { claude, calls }
}

function memoryStore(freeLeft = 1) {
  const tries = { left: freeLeft }
  const row: VisitRow & Record<string, unknown> = {
    id: 'v1',
    user_id: 'u1',
    status: 'uploaded',
    audio_path: 'u1/v1.webm',
    provider_name: 'Dr. Patel',
    started_at: '2026-12-17T15:00:00Z',
  }
  const log: string[] = []
  const messages: string[] = []
  const store: VisitStore = {
    get: async (id) => (id === row.id ? { ...row } : null),
    update: async (_id, patch) => void Object.assign(row, patch),
    signedAudioUrl: async (p) => `https://storage.example/${p}?token=signed`,
    deleteAudio: async (p) => void log.push(`deleted ${p}`),
    vocabulary: async () => ['Lisinopril', 'lisinopril', 'Dr. Anita Patel', '<b>x</b>', 'a really very long name that goes on and on'],
    addMessage: async (_v, _u, _r, content) => void messages.push(content),
    claim: async () => (tries.left > 0 ? (tries.left--, true) : false),
    refund: async () => void tries.left++,
  }
  return { store, row, log, messages, tries }
}

const fast = { everyMs: 1 }

describe('Visit Mode', () => {
  it('cleans up the words AssemblyAI should listen for', () => {
    expect(keyterms(['Lisinopril', 'lisinopril', 'Dr. Anita Patel', '<b>x</b>', 'a really very long name that goes on and on'])).toEqual([
      'Lisinopril',
      'Dr. Anita Patel',
    ])
  })

  it('waits for AssemblyAI to finish, and reports its errors', async () => {
    const ok = fakeAssembly(['queued', 'processing', 'completed'])
    expect(await waitForTranscript('k', 'tr_1', { f: ok.f, ...fast })).toEqual(UTTERANCES)
    const bad = fakeAssembly(['processing', 'error'])
    await expect(waitForTranscript('k', 'tr_1', { f: bad.f, ...fast })).rejects.toThrow(/no speech/)
  })

  it('labels the transcript with times and speakers', () => {
    expect(transcriptText(UTTERANCES)).toBe("[0:04] Speaker A: Your pressure's 150 over 95 today.\n[1:05] Speaker B: Is that bad?")
  })

  it('transcribes with Medical Mode and speaker labels, writes the recap, opens the debrief, then deletes the audio', async () => {
    const aai = fakeAssembly(['completed'])
    const { claude, calls } = fakeClaude(RECAP)
    const m = memoryStore()
    await processVisit(m.store, () => claude, 'aai-key', 'v1', 'u1', aai.f)

    expect(aai.calls[0].body).toEqual({
      audio_url: 'https://storage.example/u1/v1.webm?token=signed',
      domain: 'medical-v1',
      speaker_labels: true,
      keyterms_prompt: ['Lisinopril', 'Dr. Anita Patel'],
    })
    expect(String((calls[0].messages as { content: { text: string }[] }[])[0].content[0].text)).toContain('Seeing: Dr. Patel')
    expect(m.row).toMatchObject({ status: 'ready', recap: RECAP, transcript: UTTERANCES, audio_path: null })
    expect(m.messages).toEqual([RECAP.debrief_opening])
    // the recording is gone from both places
    expect(m.log).toEqual(['deleted u1/v1.webm'])
    expect(aai.calls.at(-1)).toMatchObject({ method: 'DELETE', url: expect.stringContaining('/tr_1') })
  })

  it('still deletes the audio when anything goes wrong', async () => {
    for (const [aai, claude, key] of [
      [fakeAssembly([], { failStart: true }), fakeClaude(RECAP).claude, 'k'],
      [fakeAssembly(['error']), fakeClaude(RECAP).claude, 'k'],
      [fakeAssembly(['completed']), fakeClaude(null).claude, 'k'], // Claude's answer didn't parse
      [fakeAssembly(['completed']), fakeClaude(RECAP).claude, undefined], // AssemblyAI key missing
    ] as const) {
      const m = memoryStore()
      await processVisit(m.store, () => claude, key, 'v1', 'u1', aai.f)
      expect(m.row).toMatchObject({ status: 'failed', error: VISIT_FAILURE, audio_path: null })
      expect(m.log).toEqual(['deleted u1/v1.webm'])
    }
  })

  it('says so kindly when the recording has no real visit in it', async () => {
    const m = memoryStore()
    await processVisit(m.store, () => fakeClaude({ ...RECAP, usable: false, problem: 'The recording was mostly silent.' }).claude, 'k', 'v1', 'u1', fakeAssembly(['completed']).f)
    expect(m.row).toMatchObject({ status: 'failed', error: 'The recording was mostly silent.' })
    expect(m.messages).toEqual([])
  })

  it('turns a free account away after its free recap, still deleting the recording, and refunds failures', async () => {
    const aai = fakeAssembly(['completed'])
    const used = memoryStore(0)
    await processVisit(used.store, () => fakeClaude(RECAP).claude, 'k', 'v1', 'u1', aai.f)
    expect(used.row).toMatchObject({ status: 'failed', error: VISIT_LIMIT, audio_path: null })
    expect(used.log).toEqual(['deleted u1/v1.webm'])
    expect(aai.calls).toHaveLength(0) // nothing sent to AssemblyAI

    const ok = memoryStore()
    await processVisit(ok.store, () => fakeClaude(RECAP).claude, 'k', 'v1', 'u1', fakeAssembly(['completed']).f)
    expect(ok.tries.left).toBe(0)

    const silent = memoryStore()
    await processVisit(silent.store, () => fakeClaude({ ...RECAP, usable: false }).claude, 'k', 'v1', 'u1', fakeAssembly(['completed']).f)
    expect(silent.tries.left).toBe(1)
    const outage = memoryStore()
    await processVisit(outage.store, () => fakeClaude(RECAP).claude, 'k', 'v1', 'u1', fakeAssembly(['error']).f)
    expect(outage.tries.left).toBe(1)
  })

  it("never touches audio outside the person's folder", async () => {
    const m = memoryStore()
    m.row.audio_path = 'u2/theirs.webm'
    await expect(processVisit(m.store, () => fakeClaude(RECAP).claude, 'k', 'v1', 'u1', fakeAssembly([]).f)).rejects.toThrow(/outside/)
    expect(m.log).toEqual([])
  })

  it("won't process someone else's visit", async () => {
    await expect(processVisit(memoryStore().store, () => fakeClaude(RECAP).claude, 'k', 'v1', 'intruder', fakeAssembly([]).f)).rejects.toThrow(
      /not found/,
    )
  })
})

describe('the debrief chat', () => {
  it('starts with the person, keeps turns alternating, and keeps only recent history', () => {
    const msgs = debriefMessages([{ role: 'assistant', content: RECAP.debrief_opening }], 'What do I take?')
    expect(msgs.map((m) => m.role)).toEqual(['user', 'assistant', 'user'])

    // two of the person's messages in a row (e.g. one failed to get a reply) are merged
    const merged = debriefMessages(
      [
        { role: 'assistant', content: 'hi' },
        { role: 'user', content: 'first' },
      ],
      'second',
    )
    expect(merged.at(-1)).toEqual({ role: 'user', content: 'first\n\nsecond' })

    const long = Array.from({ length: 100 }, (_, i) => ({ role: (i % 2 ? 'user' : 'assistant') as 'user' | 'assistant', content: `m${i}` }))
    expect(debriefMessages(long, 'now').length).toBeLessThanOrEqual(KEEP_TURNS + 2)
  })

  it('grounds Clara in the recap and transcript, with the safety rules', () => {
    const s = debriefSystem(RECAP, UTTERANCES, 'December 17, 2026')
    expect(s).toContain('Never recommend starting, stopping or changing a medicine')
    expect(s).toContain('call 911')
    expect(s).toContain('Lisinopril')
    expect(s).toContain("Speaker A: Your pressure's 150 over 95 today.")
  })
})
