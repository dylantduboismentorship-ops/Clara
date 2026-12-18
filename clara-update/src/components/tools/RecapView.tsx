import { useState, type ReactNode } from 'react'
import { AlertTriangle, CalendarPlus, Check, Pill, Plus, Printer } from 'lucide-react'
import { ReadAloud, longDate } from './ToolShell'
import { DisclaimerLine } from '../Disclaimer'
import { useCareTeam } from '../../lib/careTeam'
import { prettyName, resolveIngredients } from '../../lib/meds/sources'
import type { MedChange, Recap } from '../../lib/healthTypes'

const CHANGE: Record<MedChange, { label: string; cls: string }> = {
  new: { label: 'New', cls: 'bg-tint-blue text-action' },
  change: { label: 'Changed', cls: 'bg-tint-orange text-launch' },
  stop: { label: 'Stop', cls: 'bg-[#fdecef] text-[#b3261e]' },
  continue: { label: 'Keep taking', cls: 'bg-tint-green text-good' },
  discussed: { label: 'Talked about', cls: 'bg-mist text-muted' },
}

export function RecapView({
  recap,
  id,
  date,
  provider,
  minutes,
  checked,
  onToggle,
  debrief,
  example = false,
}: {
  recap: Recap
  id: string
  date: string
  provider: string | null
  minutes: number | null
  checked: string[]
  onToggle: (step: string) => void
  debrief: ReactNode
  /** the made-up example: nothing on it touches the person's own lists */
  example?: boolean
}) {
  const spoken = [
    recap.summary,
    recap.plan.length ? `Your plan: ${recap.plan.join(' ')}` : '',
    recap.follow_up.length ? `Next: ${recap.follow_up.map((f) => `${f.what}, ${f.when}.`).join(' ')}` : '',
    recap.call_if.length ? `Call the office if: ${recap.call_if.join(' ')}` : '',
  ].join(' ')
  const done = recap.plan.filter((p) => checked.includes(p)).length

  return (
    <article className="mt-6 space-y-6">
      {/* the recap */}
      <div className="rounded-[28px] bg-white p-6 sm:p-8">
        <p className="text-[14px] text-muted">{[longDate(date), provider, minutes && `${minutes} min`].filter(Boolean).join(' · ')}</p>
        <h2 className="mt-2 font-display text-[28px] font-semibold leading-tight text-ink sm:text-[32px]">{recap.title}</h2>
        <p className="mt-3 text-[18px] leading-[1.55] text-ink">{recap.summary}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <ReadAloud id={`recap-${id}`} text={spoken} label="Read my recap to me" />
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] text-action ring-1 ring-action hover:bg-tint-blue print:hidden"
          >
            <Printer className="h-4 w-4" /> Print or save
          </button>
        </div>
      </div>

      {/* the debrief: right under the summary, because it's the conversation people have before leaving */}
      <div className="print:hidden">{debrief}</div>

      {recap.plan.length > 0 && (
        <Section title="Your plan of care" aside={`${done} of ${recap.plan.length} done`}>
          <ul className="space-y-2">
            {recap.plan.map((step) => {
              const on = checked.includes(step)
              return (
                <li key={step}>
                  <button onClick={() => onToggle(step)} aria-pressed={on} className="flex w-full items-start gap-3 rounded-[16px] p-2 text-left hover:bg-mist">
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-1 ${on ? 'bg-good text-white ring-good' : 'ring-steel'}`}>
                      {on && <Check className="h-4 w-4" />}
                    </span>
                    <span className={`text-[16px] leading-[1.5] ${on ? 'text-muted line-through' : 'text-ink'}`}>{step}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {recap.call_if.length > 0 && (
        <div className="rounded-[24px] bg-[#fdecef] p-5 sm:p-6">
          <p className="flex items-center gap-2 text-[17px] font-semibold text-[#b3261e]">
            <AlertTriangle className="h-5 w-5" /> The doctor said to call if
          </p>
          <ul className="mt-2 space-y-1 text-[16px] text-ink">
            {recap.call_if.map((c) => (
              <li key={c}>• {c}</li>
            ))}
          </ul>
          <p className="mt-3 text-[14px] text-muted">In an emergency, call 911.</p>
        </div>
      )}

      {recap.medications.length > 0 && (
        <Section title="Medicines">
          <ul className="space-y-3">
            {recap.medications.map((m) => (
              <MedLine key={m.name} m={m} example={example} />
            ))}
          </ul>
        </Section>
      )}

      {(recap.follow_up.length > 0 || recap.tests.length > 0 || recap.referrals.length > 0) && (
        <Section title="What's next">
          <ul className="space-y-3 text-[16px] text-ink">
            {recap.follow_up.map((f) => (
              <Next key={f.what} what={f.what} detail={f.when} />
            ))}
            {recap.tests.map((t) => (
              <Next key={t.name} what={t.name} detail={t.details} />
            ))}
            {recap.referrals.map((r) => (
              <Next key={r.to} what={`See ${r.to}`} detail={r.details} />
            ))}
          </ul>
          <a href="#/setup" className="mt-4 inline-flex items-center gap-1.5 text-[15px] text-link hover:underline print:hidden">
            <CalendarPlus className="h-4 w-4" /> Add an appointment to your calendar
          </a>
        </Section>
      )}

      {(recap.findings.length > 0 || recap.diagnoses.length > 0) && (
        <Section title="What the doctor found">
          <ul className="space-y-1.5 text-[16px] text-ink">
            {recap.diagnoses.map((d) => (
              <li key={d.name}>
                <span className="font-semibold">{d.name}</span>
                {d.plain && d.plain !== d.name && <span className="text-muted">: {d.plain}</span>}
              </li>
            ))}
            {recap.findings.map((f) => (
              <li key={f}>• {f}</li>
            ))}
          </ul>
        </Section>
      )}

      {recap.words.length > 0 && (
        <Section title="Words the doctor used">
          <dl className="space-y-2.5">
            {recap.words.map((w) => (
              <div key={w.term}>
                <dt>
                  <a href={`#/dictionary?q=${encodeURIComponent(w.term)}`} className="text-[16px] font-semibold text-link hover:underline">
                    {w.term}
                  </a>
                </dt>
                <dd className="text-[15px] text-ink">{w.plain}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {recap.open_questions.length > 0 && (
        <Section title="Worth asking the office">
          <ul className="space-y-1.5 text-[16px] text-ink">
            {recap.open_questions.map((q) => (
              <li key={q}>• {q}</li>
            ))}
          </ul>
        </Section>
      )}

      <DisclaimerLine className="px-1" />
    </article>
  )
}

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="rounded-[24px] bg-white p-6 print:break-inside-avoid">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[19px] font-semibold text-ink">{title}</h3>
        {aside && <span className="text-[14px] text-muted">{aside}</span>}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Next({ what, detail }: { what: string; detail: string }) {
  return (
    <li>
      <span className="font-semibold">{what}</span>
      {detail && <span className="block text-[15px] text-muted">{detail}</span>}
    </li>
  )
}

/** A medicine from the visit, with a one-tap way to put new ones on the medication list. */
function MedLine({ m, example }: { m: Recap['medications'][number]; example: boolean }) {
  const [team, update] = useCareTeam()
  const [busy, setBusy] = useState(false)
  const c = CHANGE[m.change]
  const onList = team.meds.find((x) => x.name.toLowerCase() === m.name.toLowerCase())
  const canAdd = !example && (m.change === 'new' || m.change === 'change' || m.change === 'continue') && !onList

  async function add() {
    setBusy(true)
    try {
      const ingredients = (await resolveIngredients(m.name).catch(() => null)) ?? []
      update((t) => ({ meds: [...t.meds, { id: crypto.randomUUID(), name: prettyName(m.name), ingredients, dose: m.details.slice(0, 80) }] }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2">
          <Pill className="h-4 w-4 text-steel" />
          <span className="text-[16px] font-semibold text-ink">{m.name}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${c.cls}`}>{c.label}</span>
        </span>
        {m.details && <span className="mt-0.5 block text-[15px] text-muted">{m.details}</span>}
      </span>
      {canAdd ? (
        <button onClick={add} disabled={busy} className="flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[13px] text-action ring-1 ring-action hover:bg-tint-blue disabled:opacity-50 print:hidden">
          <Plus className="h-3.5 w-3.5" /> My medicines
        </button>
      ) : !example && onList && m.change !== 'stop' ? (
        <a href="#/medications" className="shrink-0 text-[13px] text-good print:hidden">
          ✓ On your list
        </a>
      ) : null}
    </li>
  )
}
