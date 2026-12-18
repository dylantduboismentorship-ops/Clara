import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertOctagon, Camera, ChevronDown, ChevronRight, FileText, FlaskConical, Loader2, Printer, Trash2, Upload } from 'lucide-react'
import BuddyAvatar from '../BuddyAvatar'
import { DisclaimerLine } from '../Disclaimer'
import { AccountGate, ExampleBanner, Fine, ReadAloud, ToolShell, UpgradeCard, isLimit, longDate } from './ToolShell'
import { SAMPLE_LAB } from '../../content/samples'
import { checkLabFiles, deleteLab, getLab, listLabs, uploadLab, useAllowance, useWatch } from '../../lib/health'
import type { LabFlag, LabRecord, LabReport, LabResult } from '../../lib/healthTypes'

export default function LabsPage({ onAsk }: { onAsk: () => void }) {
  const [example, setExample] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [openId, example])

  return (
    <ToolShell
      icon={<FlaskConical className="h-5 w-5 text-purple" />}
      title="What do my lab results mean?"
      intro="Upload your blood work from Labcorp, Quest, a hospital or anywhere else. Clara explains every number in plain English and helps you get your questions ready for your doctor."
    >
      {example ? (
        <>
          <ExampleBanner onClose={() => setExample(false)} />
          <LabReportView report={SAMPLE_LAB} id="example" onAsk={onAsk} />
        </>
      ) : (
        <AccountGate why="Sign in to upload your results. They're saved privately to your account." onExample={() => setExample(true)}>
          {openId ? (
            <OpenReport id={openId} onBack={() => setOpenId(null)} onAsk={onAsk} />
          ) : (
            <>
              <Uploader onStarted={setOpenId} />
              <PastReports onOpen={setOpenId} />
              <button onClick={() => setExample(true)} className="mt-6 text-[15px] text-link hover:underline">
                See an example report
              </button>
            </>
          )}
        </AccountGate>
      )}

      <Fine>
        Clara explains what your lab printed. She doesn't diagnose, and she only uses the flags and ranges on your own report.
        Ranges differ between labs, and only your doctor can say what your results mean for you. If the lab marked something as
        critical, call your doctor's office today. In an emergency, call 911. Your files are stored privately in your account, and
        are read by Claude (Anthropic) to write your explanation.
      </Fine>
    </ToolShell>
  )
}

/* ---------- uploading ---------- */

function Uploader({ onStarted }: { onStarted: (id: string) => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState('')
  const pdfInput = useRef<HTMLInputElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const allowance = useAllowance(0)

  const pick = (list: FileList | null) => {
    if (!list?.length) return
    const next = [...files.filter((f) => f.type.startsWith('image/')), ...Array.from(list)]
    const clean = next.some((f) => f.type === 'application/pdf') ? Array.from(list) : next
    setFiles(clean)
    setProblem(checkLabFiles(clean) ?? '')
  }

  async function go() {
    const p = checkLabFiles(files)
    if (p) return setProblem(p)
    setProblem('')
    try {
      const id = await uploadLab(files, setBusy)
      setFiles([])
      onStarted(id)
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  if (allowance && !allowance.paid && allowance.labsLeft === 0) return <UpgradeCard kind="lab" />

  return (
    <section
      className="mt-8 rounded-[28px] bg-white p-6 sm:p-8"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        pick(e.dataTransfer.files)
      }}
    >
      <h2 className="text-[21px] font-semibold text-ink">Upload your results</h2>
      <p className="mt-1 text-[15px] text-muted">The PDF from your patient portal works best. Photos of the printout work too.</p>
      {allowance && !allowance.paid && <p className="mt-2 text-[14px] font-semibold text-good">Your first lab report is free.</p>}

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          onClick={() => pdfInput.current?.click()}
          className="flex items-center gap-3 rounded-[20px] bg-mist p-4 text-left ring-1 ring-transparent hover:ring-action"
        >
          <FileText className="h-6 w-6 shrink-0 text-action" />
          <span>
            <span className="block text-[16px] font-semibold text-ink">Choose a PDF</span>
            <span className="block text-[13px] text-muted">From MyLabcorp, MyQuest or your portal</span>
          </span>
        </button>
        <button
          onClick={() => photoInput.current?.click()}
          className="flex items-center gap-3 rounded-[20px] bg-mist p-4 text-left ring-1 ring-transparent hover:ring-action"
        >
          <Camera className="h-6 w-6 shrink-0 text-action" />
          <span>
            <span className="block text-[16px] font-semibold text-ink">Take or add photos</span>
            <span className="block text-[13px] text-muted">One photo per page, in good light</span>
          </span>
        </button>
      </div>
      <input ref={pdfInput} type="file" accept="application/pdf" hidden onChange={(e) => (pick(e.target.files), (e.target.value = ''))} />
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        hidden
        onChange={(e) => (pick(e.target.files), (e.target.value = ''))}
      />

      {files.length > 0 && (
        <ul className="mt-5 space-y-2">
          {files.map((f, i) => (
            <li key={`${f.name}${i}`} className="flex items-center justify-between gap-3 rounded-[14px] bg-mist px-4 py-2.5 text-[15px] text-ink">
              <span className="truncate">{f.type === 'application/pdf' ? f.name : `Page ${i + 1}`}</span>
              <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="text-steel hover:text-ink">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {problem && <p className="mt-4 text-[15px] text-[#c4314b]" role="alert">{problem}</p>}

      <button
        onClick={go}
        disabled={!files.length || !!busy}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-action py-3.5 text-[17px] text-white hover:bg-[#0077ed] disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
        {busy || 'Explain my results'}
      </button>
    </section>
  )
}

/* ---------- past reports ---------- */

function PastReports({ onOpen }: { onOpen: (id: string) => void }) {
  const [labs, setLabs] = useState<LabRecord[] | null>(null)
  useEffect(() => {
    listLabs().then(setLabs).catch(() => setLabs([]))
  }, [])
  if (!labs?.length) return null
  return (
    <section className="mt-10">
      <h2 className="text-[21px] font-semibold text-ink">Your reports</h2>
      <ul className="mt-3 space-y-2">
        {labs.map((l) => {
          const flagged = l.report?.results.filter((r) => isFlagged(r.flag)).length ?? 0
          return (
            <li key={l.id}>
              <button onClick={() => onOpen(l.id)} className="flex w-full items-center justify-between gap-3 rounded-[20px] bg-white p-4 text-left hover:ring-1 hover:ring-action">
                <span>
                  <span className="block text-[16px] font-semibold text-ink">
                    {l.lab || 'Lab report'} · {longDate(l.collected_on ?? l.created_at)}
                  </span>
                  <span className="block text-[13px] text-muted">
                    {l.status === 'ready'
                      ? `${l.report?.results.length ?? 0} results · ${flagged} flagged by the lab`
                      : l.status === 'failed'
                        ? "Couldn't be read"
                        : 'Clara is reading it…'}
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

function OpenReport({ id, onBack, onAsk }: { id: string; onBack: () => void; onAsk: () => void }) {
  const load = useCallback(() => getLab(id), [id])
  const { value: lab, timedOut } = useWatch(load, (l: LabRecord) => l.status === 'ready' || l.status === 'failed')

  return (
    <div className="mt-8">
      <button onClick={onBack} className="text-[15px] text-link hover:underline print:hidden">
        ← All reports
      </button>
      {!lab || lab.status === 'uploaded' || lab.status === 'reading' ? (
        <div className="mt-6 flex items-start gap-4 rounded-[24px] bg-white p-6">
          <BuddyAvatar size={44} />
          <div>
            <p className="flex items-center gap-2 text-[17px] font-semibold text-ink">
              {!timedOut && <Loader2 className="h-5 w-5 animate-spin text-action" />}
              {timedOut ? 'This is taking longer than usual.' : 'Reading your report…'}
            </p>
            <p className="mt-1 text-[15px] text-muted">
              {timedOut
                ? 'Check back in a few minutes. Your report is saved, and it will show up in your list when it’s ready.'
                : 'Usually under a minute. You can leave this page; your report will be waiting in your list.'}
            </p>
          </div>
        </div>
      ) : lab.status === 'failed' ? (
        <FailedReport lab={lab} onBack={onBack} />
      ) : (
        lab.report && <LabReportView report={lab.report} id={lab.id} onAsk={onAsk} />
      )}
    </div>
  )
}

function FailedReport({ lab, onBack }: { lab: LabRecord; onBack: () => void }) {
  return (
    <div className="mt-6 rounded-[24px] bg-white p-6">
      <p className="text-[17px] font-semibold text-ink">{isLimit(lab.error) ? 'Time to pick a plan.' : "Clara couldn't read this one."}</p>
      <p className="mt-1 text-[15px] text-muted">{lab.error}</p>
      <div className="mt-4 flex gap-3">
        {isLimit(lab.error) ? (
          <a href="#pricing" className="rounded-full bg-action px-5 py-2.5 text-[15px] text-white">
            See plans
          </a>
        ) : (
          <button onClick={onBack} className="rounded-full bg-action px-5 py-2.5 text-[15px] text-white">
            Try another upload
          </button>
        )}
        <button onClick={() => deleteLab(lab).then(onBack)} className="rounded-full px-5 py-2.5 text-[15px] text-action ring-1 ring-action">
          Delete it
        </button>
      </div>
    </div>
  )
}

/* ---------- the explanation ---------- */

const isFlagged = (f: LabFlag) => f === 'critical' || f === 'high' || f === 'low' || f === 'abnormal'

const FLAG_STYLE: Record<LabFlag, { label: string; cls: string }> = {
  critical: { label: 'Critical', cls: 'bg-[#fdecef] text-[#b3261e]' },
  high: { label: 'High', cls: 'bg-tint-orange text-launch' },
  low: { label: 'Low', cls: 'bg-tint-orange text-launch' },
  abnormal: { label: 'Flagged', cls: 'bg-tint-orange text-launch' },
  normal: { label: 'In range', cls: 'bg-tint-green text-good' },
  none: { label: 'No range given', cls: 'bg-mist text-muted' },
}

export function LabReportView({ report, id, onAsk }: { report: LabReport; id: string; onAsk: () => void }) {
  const flagged = report.results.filter((r) => isFlagged(r.flag))
  const panels = useMemo(() => {
    const m = new Map<string, LabResult[]>()
    for (const r of report.results) m.set(r.panel || 'Other', [...(m.get(r.panel || 'Other') ?? []), r])
    return [...m.entries()]
  }, [report])
  const spoken = [report.overview, ...flagged.map((r) => `${r.test}: ${r.value} ${r.unit}. The lab marked it ${FLAG_STYLE[r.flag].label.toLowerCase()}. ${r.measures} ${r.meaning}`)].join(' ')

  return (
    <article className="mt-6 space-y-6" aria-live="polite">
      <div className="rounded-[28px] bg-white p-6 sm:p-8">
        <p className="text-[14px] text-muted">
          {[report.lab, report.collected_on && `Collected ${longDate(report.collected_on)}`, report.ordered_by && `Ordered by ${report.ordered_by}`]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <h2 className="mt-2 font-display text-[28px] font-semibold leading-tight text-ink sm:text-[32px]">Here's what your results say.</h2>
        <p className="mt-3 text-[18px] leading-[1.55] text-ink">{report.overview}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <ReadAloud id={`lab-${id}`} text={spoken} />
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] text-action ring-1 ring-action hover:bg-tint-blue print:hidden">
            <Printer className="h-4 w-4" /> Print for my doctor
          </button>
        </div>
      </div>

      {report.call_today.length > 0 && (
        <div className="rounded-[24px] bg-[#fdecef] p-5 sm:p-6" role="alert">
          <p className="flex items-center gap-2 text-[17px] font-semibold text-[#b3261e]">
            <AlertOctagon className="h-5 w-5" /> Call your doctor today
          </p>
          <ul className="mt-2 space-y-1 text-[16px] text-ink">
            {report.call_today.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {flagged.length > 0 && (
        <section>
          <h3 className="text-[21px] font-semibold text-ink">What the lab flagged</h3>
          <div className="mt-3 space-y-3">
            {flagged.map((r) => (
              <ResultCard key={`${r.panel}${r.test}`} r={r} open />
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="text-[21px] font-semibold text-ink">All your results</h3>
        {panels.map(([panel, rows]) => (
          <div key={panel} className="mt-4">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">{panel}</p>
            <div className="mt-2 space-y-2">
              {rows.map((r) => (
                <ResultCard key={r.test} r={r} />
              ))}
            </div>
          </div>
        ))}
      </section>

      {report.questions.length > 0 && (
        <section className="rounded-[24px] bg-tint-blue p-6">
          <h3 className="text-[19px] font-semibold text-ink">Questions to ask your doctor</h3>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[16px] text-ink">
            {report.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
          <div className="mt-5 flex items-start gap-3 print:hidden">
            <BuddyAvatar size={36} />
            <p className="text-[15px] text-ink">
              Want me to help you get ready for that conversation?{' '}
              <button onClick={onAsk} className="font-semibold text-link hover:underline">
                Ask Clara
              </button>
            </p>
          </div>
        </section>
      )}

      <DisclaimerLine className="px-1" />
    </article>
  )
}

function ResultCard({ r, open: startOpen = false }: { r: LabResult; open?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const f = FLAG_STYLE[r.flag]
  return (
    <div className="rounded-[20px] bg-white p-4 sm:p-5 print:break-inside-avoid">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="block text-[16px] font-semibold text-ink">{r.test}</span>
          <span className="mt-0.5 block text-[15px] text-ink">
            <span className="font-semibold">{r.value}</span> {r.unit}
            {r.range && <span className="text-muted"> · lab range {r.range}</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${f.cls}`}>{f.label}</span>
          <ChevronDown className={`h-4 w-4 text-steel transition-transform print:hidden ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-2 border-t border-control pt-3 text-[15px] leading-[1.55] text-ink">
          <p>
            <span className="font-semibold">What it measures: </span>
            {r.measures}
          </p>
          {r.meaning && (
            <p>
              <span className="font-semibold">What this can mean: </span>
              {r.meaning}
            </p>
          )}
          <a href={`#/dictionary?q=${encodeURIComponent(r.test.replace(/\s*\(.*\)$/, ''))}`} className="inline-block text-[14px] text-link hover:underline print:hidden">
            Look it up in the dictionary
          </a>
        </div>
      )}
    </div>
  )
}
