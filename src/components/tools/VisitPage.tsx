import { useCallback, useEffect, useState } from 'react'
import { Check, ChevronRight, Ear, Loader2, Mic, Pause, Play, ShieldCheck, Square, Trash2 } from 'lucide-react'
import BuddyAvatar from '../BuddyAvatar'
import ClaraStage from './ClaraStage'
import { endLive } from '../../lib/liveClara'
import { useVoiceReady } from '../../lib/speak'
import { AccountGate, ExampleBanner, Fine, ToolShell, UpgradeCard, isLimit, longDate } from './ToolShell'
import { RecapView } from './RecapView'
import { Debrief } from './Debrief'
import { SAMPLE_VISIT } from '../../content/samples'
import { useCareTeam } from '../../lib/careTeam'
import { createVisit, deleteVisit, finishVisit, getVisit, listVisits, setChecked, useAllowance, useWatch } from '../../lib/health'
import type { VisitRecord, VisitStatus } from '../../lib/healthTypes'
import { canRecord, mmss, useRecorder } from '../../lib/recorder'

type View = { kind: 'home' } | { kind: 'record'; id: string; provider: string } | { kind: 'open'; id: string }

export default function VisitPage({ onAsk }: { onAsk: () => void }) {
  const [example, setExample] = useState(false)
  const [view, setView] = useState<View>({ kind: 'home' })
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [view.kind, example])
  // Clara's live face is billed by the minute: close it on the start screen and when leaving Visit Mode
  useEffect(() => {
    if (view.kind === 'home' || example) endLive()
  }, [view.kind, example])
  useEffect(() => () => endLive(), [])

  return (
    <ToolShell
      icon={<Ear className="h-5 w-5 text-action" />}
      title="Visit Mode: Clara listens, so you don't miss a thing."
      intro="Turn it on when the doctor walks in. Clara quietly listens to the visit, then gives you a recap, your plan of care and your next steps, and talks it all through with you before you leave the parking lot."
    >
      {example ? (
        <>
          <ExampleBanner onClose={() => setExample(false)} />
          <ExampleVisit />
        </>
      ) : (
        <AccountGate why="Sign in to use Visit Mode. Your recaps are saved privately to your account." onExample={() => setExample(true)}>
          {view.kind === 'home' && (
            <>
              <BeforeVisit onStart={(id, provider) => setView({ kind: 'record', id, provider })} />
              <PastVisits onOpen={(id) => setView({ kind: 'open', id })} />
              <button onClick={() => setExample(true)} className="mt-6 text-[15px] text-link hover:underline">
                See an example recap
              </button>
            </>
          )}
          {view.kind === 'record' && (
            <Recording
              id={view.id}
              provider={view.provider}
              onDone={(id) => setView({ kind: 'open', id })}
              onCancel={() => setView({ kind: 'home' })}
            />
          )}
          {view.kind === 'open' && <OpenVisit id={view.id} onBack={() => setView({ kind: 'home' })} />}
        </AccountGate>
      )}

      <Fine>
        Only record with everyone's permission. In many states, including Florida, recording a conversation without everyone's
        consent is against the law. Clara isn't a doctor: the recap only reflects what was said in the room, and it can miss or
        mishear things, so check anything important with your doctor's office. Your recording is turned into text by AssemblyAI
        and the recap is written by Claude (Anthropic). The audio is deleted as soon as the text is ready; the written transcript
        and recap stay private in your account until you delete them.
      </Fine>
    </ToolShell>
  )
}

/* ---------- before the visit: who, and everyone's okay ---------- */

const ASK = '"Would it be okay if I record our visit so I can remember everything? It stays private to me."'

function BeforeVisit({ onStart }: { onStart: (id: string, provider: string) => void }) {
  const [team] = useCareTeam()
  const [doctor, setDoctor] = useState(team.doctors[0]?.npi ?? '')
  const [other, setOther] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const allowance = useAllowance(0)

  const chosen = team.doctors.find((d) => d.npi === doctor)
  const providerName = chosen ? chosen.name : other.trim()

  async function start() {
    setBusy(true)
    setError('')
    try {
      const id = await createVisit({ name: providerName, npi: chosen?.npi })
      onStart(id, providerName)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  if (allowance && !allowance.paid && allowance.visitsLeft === 0) return <UpgradeCard kind="visit" />

  if (!canRecord) {
    return (
      <div className="mt-8 rounded-[24px] bg-white p-6 text-[16px] text-ink">
        This browser can't record audio. On iPhone use Safari, and on Android or a computer use Chrome.
      </div>
    )
  }

  return (
    <section className="mt-8 rounded-[28px] bg-white p-6 sm:p-8">
      <h2 className="text-[21px] font-semibold text-ink">Before the doctor comes in</h2>
      {allowance && !allowance.paid && <p className="mt-1 text-[14px] font-semibold text-good">Your first visit recap is free.</p>}

      <label className="mt-5 block text-[15px] font-semibold text-ink" htmlFor="visit-who">
        Who are you seeing?
      </label>
      {team.doctors.length > 0 ? (
        <select
          id="visit-who"
          value={doctor}
          onChange={(e) => setDoctor(e.target.value)}
          className="mt-2 h-12 w-full rounded-full bg-mist px-4 text-[16px] text-ink outline-none focus:ring-2 focus:ring-action"
        >
          {team.doctors.map((d) => (
            <option key={d.npi} value={d.npi}>
              {d.name}
              {d.specialty ? ` (${d.specialty})` : ''}
            </option>
          ))}
          <option value="">Someone else</option>
        </select>
      ) : null}
      {(!team.doctors.length || !chosen) && (
        <input
          id={team.doctors.length ? undefined : 'visit-who'}
          value={other}
          onChange={(e) => setOther(e.target.value)}
          placeholder="e.g. Dr. Patel, cardiology (optional)"
          className="mt-2 h-12 w-full rounded-full bg-mist px-4 text-[16px] text-ink outline-none focus:ring-2 focus:ring-action"
        />
      )}

      <div className="mt-6 rounded-[20px] bg-tint-blue p-5">
        <p className="flex items-center gap-2 text-[16px] font-semibold text-ink">
          <ShieldCheck className="h-5 w-5 text-action" /> First, ask everyone in the room
        </p>
        <p className="mt-2 text-[15px] leading-[1.5] text-ink">
          It's the law in many states, and it's good manners. You can say: <span className="italic">{ASK}</span>
        </p>
        <label className="mt-4 flex cursor-pointer items-start gap-3 text-[16px] text-ink">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 accent-[#0071e3]"
          />
          Everyone in the room said it's okay to record.
        </label>
      </div>

      <ul className="mt-5 space-y-1.5 text-[15px] text-muted">
        <li>• Set your phone face up between you and the doctor.</li>
        <li>• Keep this screen open until the visit ends. Clara keeps it awake for you.</li>
        <li>• Tap pause any time you want a private moment.</li>
      </ul>

      {error && <p className="mt-4 text-[15px] text-[#c4314b]" role="alert">{error}</p>}

      <button
        onClick={start}
        disabled={!agreed || busy}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-action py-3.5 text-[17px] text-white hover:bg-[#0077ed] disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mic className="h-5 w-5" />} Start listening
      </button>
    </section>
  )
}

/* ---------- during the visit ---------- */

function Recording({ id, provider, onDone, onCancel }: { id: string; provider: string; onDone: (id: string) => void; onCancel: () => void }) {
  const r = useRecorder()
  const [saving, setSaving] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    r.start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function end() {
    try {
      const { audio, seconds } = await r.stop()
      if (seconds < 20) {
        setError("That was under 20 seconds, so there's nothing for Clara to recap. Start again when the doctor comes in.")
        await deleteVisit(id).catch(() => {})
        return
      }
      await finishVisit(id, audio, seconds, setSaving)
      onDone(id)
    } catch (e) {
      setSaving('')
      setError(`${(e as Error).message}. Your recording wasn't saved.`)
    }
  }

  async function cancel() {
    if (r.state === 'recording' || r.state === 'paused') {
      if (!confirm('Stop and throw away this recording?')) return
    }
    r.discard()
    await deleteVisit(id).catch(() => {})
    onCancel()
  }

  const live = r.state === 'recording'

  if (error || r.error) {
    return (
      <div className="mt-8 rounded-[24px] bg-white p-6">
        <p className="text-[16px] text-ink" role="alert">{error || r.error}</p>
        <button onClick={cancel} className="mt-4 rounded-full bg-action px-5 py-2.5 text-[15px] text-white">
          Back
        </button>
      </div>
    )
  }

  return (
    <section className="mt-8 rounded-[32px] bg-white p-6 text-center sm:p-10">
      <ClaraStage hold listening={live} level={r.level} size="md" />
      <p className="mt-5 flex items-center justify-center gap-2 text-[15px] font-semibold text-ink">
        <span className={`h-2.5 w-2.5 rounded-full ${live ? 'animate-pulse bg-[#e0245e]' : 'bg-steel'}`} />
        {saving || (r.state === 'starting' ? 'Getting the microphone ready…' : live ? 'Clara is listening' : 'Paused')}
      </p>
      {provider && <p className="mt-1 text-[14px] text-muted">Visit with {provider}</p>}

      <p className="mt-4 font-display text-[56px] font-semibold tabular-nums leading-none text-ink sm:text-[72px]" aria-live="off">
        {mmss(r.seconds)}
      </p>

      {saving ? (
        <p className="mt-8 flex items-center justify-center gap-2 text-[16px] text-muted">
          <Loader2 className="h-5 w-5 animate-spin" /> {saving}
        </p>
      ) : (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {r.state === 'paused' ? (
            <button onClick={r.resume} className="flex items-center gap-2 rounded-full px-6 py-3.5 text-[17px] text-action ring-1 ring-action">
              <Play className="h-5 w-5" /> Resume
            </button>
          ) : (
            <button onClick={r.pause} disabled={!live} className="flex items-center gap-2 rounded-full px-6 py-3.5 text-[17px] text-action ring-1 ring-action disabled:opacity-50">
              <Pause className="h-5 w-5" /> Pause
            </button>
          )}
          <button
            onClick={end}
            disabled={r.state !== 'recording' && r.state !== 'paused'}
            className="flex items-center gap-2 rounded-full bg-action px-6 py-3.5 text-[17px] text-white hover:bg-[#0077ed] disabled:opacity-50"
          >
            <Square className="h-4 w-4 fill-current" /> End visit
          </button>
        </div>
      )}

      {!saving && (
        <button onClick={cancel} className="mt-6 text-[14px] text-muted hover:text-ink">
          Cancel and delete
        </button>
      )}
      <p className="mt-6 text-[13px] text-steel">Keep this screen open. If your phone locks, the recording stops.</p>
    </section>
  )
}

/* ---------- after: progress, then the recap and debrief ---------- */

const STEPS: { status: VisitStatus[]; label: string }[] = [
  { status: ['uploaded'], label: 'Recording saved' },
  { status: ['transcribing'], label: 'Turning the conversation into text' },
  { status: ['summarizing'], label: 'Writing your recap and plan' },
]

function OpenVisit({ id, onBack }: { id: string; onBack: () => void }) {
  const load = useCallback(() => getVisit(id), [id])
  const { value, timedOut } = useWatch(load, (v: VisitRecord) => v.status === 'ready' || v.status === 'failed')
  const [visit, setVisit] = useState<VisitRecord | null>(null)
  useEffect(() => setVisit(value), [value])

  if (!visit || !['ready', 'failed'].includes(visit.status)) {
    const at = STEPS.findIndex((s) => visit && s.status.includes(visit.status))
    return (
      <div className="mt-8">
        <button onClick={onBack} className="text-[15px] text-link hover:underline">
          ← All visits
        </button>
        <div className="mt-6 rounded-[24px] bg-white p-6">
          <div className="flex items-start gap-4">
            <BuddyAvatar size={44} />
            <div>
              <p className="text-[17px] font-semibold text-ink">{timedOut ? 'This is taking longer than usual.' : 'Got it. Give me a minute.'}</p>
              <p className="mt-1 text-[15px] text-muted">
                {timedOut ? 'Check back in a few minutes; your visit will be in your list.' : 'Most visits take a minute or two. You can leave this page; I’ll keep working.'}
              </p>
            </div>
          </div>
          <ol className="mt-6 space-y-3">
            {STEPS.map((s, i) => {
              const done = at > i
              const now = at === i || (at === -1 && i === 0)
              return (
                <li key={s.label} className={`flex items-center gap-3 text-[16px] ${done || now ? 'text-ink' : 'text-steel'}`}>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full ${done ? 'bg-good text-white' : 'bg-mist'}`}>
                    {done ? <Check className="h-4 w-4" /> : now ? <Loader2 className="h-4 w-4 animate-spin text-action" /> : i + 1}
                  </span>
                  {s.label}
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    )
  }

  if (visit.status === 'failed' || !visit.recap) {
    return (
      <div className="mt-8 rounded-[24px] bg-white p-6">
        <p className="text-[17px] font-semibold text-ink">{isLimit(visit.error) ? 'Time to pick a plan.' : "Clara couldn't make a recap this time."}</p>
        <p className="mt-1 text-[15px] text-muted">{visit.error}</p>
        <div className="mt-4 flex gap-3">
          {isLimit(visit.error) && (
            <a href="#pricing" className="rounded-full bg-action px-5 py-2.5 text-[15px] text-white">
              See plans
            </a>
          )}
          <button onClick={onBack} className="rounded-full bg-action px-5 py-2.5 text-[15px] text-white">
            Back
          </button>
          <button onClick={() => deleteVisit(visit.id).then(onBack)} className="rounded-full px-5 py-2.5 text-[15px] text-action ring-1 ring-action">
            Delete it
          </button>
        </div>
      </div>
    )
  }

  const toggle = (step: string) => {
    const checked = visit.checked.includes(step) ? visit.checked.filter((s) => s !== step) : [...visit.checked, step]
    setVisit({ ...visit, checked })
    setChecked(visit.id, checked).catch(() => {})
  }

  return (
    <div className="mt-8">
      <button onClick={onBack} className="text-[15px] text-link hover:underline print:hidden">
        ← All visits
      </button>
      <ClaraHere />
      <RecapView
        recap={visit.recap}
        id={visit.id}
        date={visit.started_at}
        provider={visit.provider_name}
        minutes={visit.duration_seconds ? Math.max(1, Math.round(visit.duration_seconds / 60)) : null}
        checked={visit.checked}
        onToggle={toggle}
        debrief={<Debrief visitId={visit.id} />}
      />
      <button
        onClick={() => confirm('Delete this visit, its recap and your chat with Clara?') && deleteVisit(visit.id).then(onBack)}
        className="mt-10 flex items-center gap-2 text-[14px] text-muted hover:text-ink print:hidden"
      >
        <Trash2 className="h-4 w-4" /> Delete this visit
      </button>
    </div>
  )
}

function PastVisits({ onOpen }: { onOpen: (id: string) => void }) {
  const [visits, setVisits] = useState<VisitRecord[] | null>(null)
  useEffect(() => {
    listVisits().then(setVisits).catch(() => setVisits([]))
  }, [])
  if (!visits?.length) return null
  return (
    <section className="mt-10">
      <h2 className="text-[21px] font-semibold text-ink">Your visits</h2>
      <ul className="mt-3 space-y-2">
        {visits.map((v) => {
          const left = v.recap ? v.recap.plan.filter((p) => !v.checked.includes(p)).length : 0
          return (
            <li key={v.id}>
              <button onClick={() => onOpen(v.id)} className="flex w-full items-center justify-between gap-3 rounded-[20px] bg-white p-4 text-left hover:ring-1 hover:ring-action">
                <span>
                  <span className="block text-[16px] font-semibold text-ink">{v.recap?.title || (v.provider_name ? `Visit with ${v.provider_name}` : 'Visit')}</span>
                  <span className="block text-[13px] text-muted">
                    {longDate(v.started_at)} ·{' '}
                    {v.status === 'ready' ? (left ? `${left} to-do${left > 1 ? 's' : ''} left` : 'All done') : v.status === 'failed' ? 'No recap' : 'Clara is working on it…'}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-steel" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ClaraHere({ example = false }: { example?: boolean }) {
  const voice = useVoiceReady()
  return (
    <div className="mt-6 rounded-[28px] bg-white p-6 text-center print:hidden sm:p-8">
      <ClaraStage live={!example} />
      <p className="mt-4 text-[17px] font-semibold text-ink">I'm right here.</p>
      <p className="mt-1 text-[15px] text-muted">
        {voice ? 'Tap "Read my recap to me" and I\'ll walk you through it, or ask me anything below.' : 'Here’s your recap. Ask me anything about it below.'}
      </p>
    </div>
  )
}

function ExampleVisit() {
  const [checked, setCheckedState] = useState<string[]>([SAMPLE_VISIT.recap.plan[0]])
  return (
    <>
    <ClaraHere example />
    <RecapView
      recap={SAMPLE_VISIT.recap}
      id="example"
      date={SAMPLE_VISIT.date}
      provider={SAMPLE_VISIT.provider}
      minutes={SAMPLE_VISIT.minutes}
      checked={checked}
      onToggle={(s) => setCheckedState((c) => (c.includes(s) ? c.filter((x) => x !== s) : [...c, s]))}
      debrief={<Debrief example={SAMPLE_VISIT.chat} />}
      example
    />
    </>
  )
}
