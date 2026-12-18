import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Copy,
  Dna,
  ExternalLink,
  GlassWater,
  Loader2,
  Pill,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import BuddyAvatar from '../BuddyAvatar'
import { DisclaimerCard } from '../Disclaimer'
import { useCareTeam } from '../../lib/careTeam'
import { geneNotes, useMedCheck } from '../../lib/meds/useMedCheck'
import { loadDrugNames, prettyName, resolveIngredients, suggestNames, type Med } from '../../lib/meds/sources'
import { sectionName, type DuplicateFinding, type FoodFinding, type PairFinding } from '../../lib/meds/interactions'
import { useSession } from '../../lib/auth'
import { useMyPlan } from '../../lib/billing'
import { RefillLine, RefillTextsNote } from './RefillTracker'

export default function MedicationsPage({ onAsk }: { onAsk: () => void }) {
  const [team, update, { signedIn }] = useCareTeam()
  const { user } = useSession()
  const mine = useMyPlan(user?.id)
  const meds = team.meds
  const check = useMedCheck(meds)
  const genes = useMemo(() => geneNotes(meds), [meds])
  const nameOf = (id: string) => meds.find((m) => m.id === id)?.name ?? ''

  const r = check.report
  const serious = r ? r.pairs.filter((p) => p.severity === 'serious').length + r.duplicates.filter((d) => d.severity === 'serious').length : 0
  const caution = r ? r.pairs.filter((p) => p.severity === 'caution').length + r.duplicates.filter((d) => d.severity === 'caution').length : 0

  return (
    <main className="min-h-screen bg-mist px-5 pb-24 pt-10 sm:px-8 sm:pt-14 print:bg-white print:p-0">
      <div className="mx-auto max-w-[760px]">
        <a href="#top" className="inline-flex items-center gap-1 text-[15px] text-link hover:underline print:hidden">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </a>

        <section className="mt-10 print:mt-0">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white print:hidden">
            <Pill className="h-5 w-5 text-good" />
          </span>
          <h1 className="mt-5 font-display text-[34px] font-semibold leading-[1.1] text-ink sm:text-[44px]">Your medications, all in one place.</h1>
          <p className="mt-3 max-w-[620px] text-[17px] leading-[1.5] text-muted sm:text-[19px] print:hidden">
            Add everything you take: prescriptions, over-the-counter medicines and supplements. Clara checks the official FDA labels
            to see how they work together, and keeps track of your refills so you don't run out.
          </p>
          <DisclaimerCard className="mt-6" />
        </section>

        <AddMed onAdd={(m) => update((t) => ({ meds: [...t.meds, m] }))} existing={meds} />

        {/* the list */}
        {meds.length > 0 && (
          <ul className="mt-6 space-y-3">
            {meds.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-[22px] bg-white p-4 sm:p-5 print:rounded-none print:border-b print:p-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] font-semibold text-ink">
                    {m.name}
                    {genes.some((g) => g.medId === m.id) && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-tint-purple px-2 py-0.5 align-middle text-[12px] font-medium text-purple">
                        <Dna className="h-3.5 w-3.5" /> Genes matter
                      </span>
                    )}
                  </p>
                  <p className="text-[13px] text-muted">
                    {m.ingredients.length === 0
                      ? 'Not in the national drug list, so Clara can only check it against your other medicines’ labels'
                      : m.ingredients.map((i) => prettyName(i.name)).join(' + ') !== m.name
                        ? m.ingredients.map((i) => prettyName(i.name)).join(' + ')
                        : ''}
                  </p>
                </div>
                <input
                  value={m.dose ?? ''}
                  onChange={(e) => update((t) => ({ meds: t.meds.map((x) => (x.id === m.id ? { ...x, dose: e.target.value } : x)) }))}
                  placeholder="How you take it, e.g. 1 pill at night"
                  aria-label={`How you take ${m.name}`}
                  className="h-10 w-full rounded-full bg-mist px-4 text-[15px] text-ink outline-none focus:ring-2 focus:ring-action sm:w-[260px] print:bg-transparent"
                />
                <button
                  onClick={() => update((t) => ({ meds: t.meds.filter((x) => x.id !== m.id) }))}
                  aria-label={`Remove ${m.name}`}
                  className="rounded-full p-2 text-steel hover:bg-mist hover:text-ink print:hidden"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <div className="w-full">
                  <RefillLine
                    med={m}
                    pharmacies={team.pharmacies}
                    onChange={(refill) =>
                      update((t) => ({
                        meds: t.meds.map((x) => {
                          if (x.id !== m.id) return x
                          const { refill: _old, ...rest } = x
                          return refill ? { ...rest, refill } : rest
                        }),
                      }))
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        )}

        {meds.some((m) => m.refill) && (
          <RefillTextsNote signedIn={signedIn} plan={mine?.plan ?? null} canText={!!team.phone && team.smsOptIn} />
        )}

        {meds.length === 0 && (
          <div className="mt-8 flex items-start gap-3 rounded-[22px] bg-white p-5">
            <BuddyAvatar size={40} />
            <p className="text-[15px] leading-[1.5] text-ink">
              <span className="font-semibold">Tip:</span> grab your pill bottles and go one by one. Don't forget vitamins, fish oil, sleep
              aids and pain relievers. Those count too.
            </p>
          </div>
        )}

        {/* results */}
        {meds.length >= 1 && (
          <section className="mt-12" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-[28px] font-semibold text-ink sm:text-[32px]">How they work together</h2>
              <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-full px-4 py-2 text-[15px] text-action ring-1 ring-action hover:bg-tint-blue print:hidden">
                <Printer className="h-4 w-4" /> Print for my pharmacist
              </button>
            </div>

            {check.checking && (
              <p className="mt-4 flex items-center gap-2 text-[17px] text-muted">
                <Loader2 className="h-5 w-5 animate-spin" /> Reading the FDA labels…
              </p>
            )}

            {r && !check.checking && (
              <>
                <Summary serious={serious} caution={caution} count={meds.length} foods={r.foods.length} />

                <div className="mt-6 space-y-4">
                  {r.duplicates.filter((d) => d.severity === 'serious').map((d) => <Duplicate key={`${d.a}${d.b}`} d={d} nameOf={nameOf} />)}
                  {r.pairs.map((p) => <PairCard key={`${p.a}${p.b}`} p={p} nameOf={nameOf} />)}
                  {r.duplicates.filter((d) => d.severity === 'caution').map((d) => <Duplicate key={`${d.a}${d.b}`} d={d} nameOf={nameOf} />)}
                </div>

                {r.foods.length > 0 && (
                  <div className="mt-10">
                    <h3 className="text-[21px] font-semibold text-ink">Food and drink</h3>
                    <div className="mt-3 space-y-3">{r.foods.map((f) => <Food key={`${f.med}${f.item}`} f={f} nameOf={nameOf} />)}</div>
                  </div>
                )}

                {check.failed.length > 0 && (
                  <p className="mt-6 text-[15px] text-[#c4314b]">
                    Couldn't reach the FDA for {check.failed.join(', ')}. Check your connection; Clara will try again when you come back.
                  </p>
                )}
                {r.noLabel.length > 0 && (
                  <p className="mt-6 text-[15px] leading-[1.5] text-muted">
                    <span className="font-semibold text-ink">{r.noLabel.map(nameOf).join(', ')}</span>: supplements and some products don't have an FDA
                    label of their own. Clara still checked whether your other medicines' labels mention {r.noLabel.length > 1 ? 'them' : 'it'}.
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {genes.length > 0 && <Genes notes={genes} />}

        {meds.length > 0 && (
          <div className="mt-10 flex items-start gap-3 rounded-[22px] bg-tint-blue p-5 print:hidden">
            <BuddyAvatar size={40} />
            <div>
              <p className="text-[15px] leading-[1.5] text-ink">
                <span className="font-semibold">Something here worry you?</span> Don't stop or change a medicine on your own. I'll help you
                write down the question so you can ask your pharmacist or doctor.
              </p>
              <button onClick={onAsk} className="mt-2 text-[15px] font-semibold text-link hover:underline">
                Ask Clara
              </button>
            </div>
          </div>
        )}

        <footer className="mt-16 border-t border-control pt-6 text-[13px] leading-[1.6] text-steel">
          Clara reads the official FDA drug labels (
          <a href="https://open.fda.gov" target="_blank" rel="noopener noreferrer" className="text-link hover:underline">openFDA</a>
          ), drug names and classes from the National Library of Medicine (
          <a href="https://www.nlm.nih.gov/research/umls/rxnorm/" target="_blank" rel="noopener noreferrer" className="text-link hover:underline">RxNorm</a>
          ), and gene guidance from{' '}
          <a href="https://cpicpgx.org" target="_blank" rel="noopener noreferrer" className="text-link hover:underline">CPIC</a>. Clara is an AI assistant, not a pharmacist or
          doctor. This is information, not medical advice, and it may not include every interaction. Always check with your pharmacist or doctor before starting, stopping or
          changing any medicine.
        </footer>
      </div>
    </main>
  )
}

/* ---------- adding ---------- */

function AddMed({ onAdd, existing }: { onAdd: (m: Med) => void; existing: Med[] }) {
  const [names, setNames] = useState<string[] | null>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [adding, setAdding] = useState(false)
  const [note, setNote] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadDrugNames().then(setNames).catch(() => setNames([]))
  }, [])

  const suggestions = useMemo(() => (names ? suggestNames(names, query) : []), [names, query])

  async function add(name: string) {
    const clean = name.trim()
    if (!clean) return
    if (existing.some((m) => m.name.toLowerCase() === clean.toLowerCase())) {
      setNote(`${clean} is already on your list.`)
      return
    }
    setAdding(true)
    setNote('')
    setOpen(false)
    try {
      const ingredients = (await resolveIngredients(clean)) ?? []
      onAdd({ id: crypto.randomUUID(), name: prettyName(clean), ingredients })
      if (!ingredients.length) setNote(`Added ${clean}. It isn't in the national drug list, so double-check the spelling.`)
      setQuery('')
      inputRef.current?.focus()
    } catch {
      setNote("Couldn't reach the drug list just now. Check your connection and try again.")
    } finally {
      setAdding(false)
    }
  }

  return (
    <form
      className="relative mt-8"
      onSubmit={(e) => {
        e.preventDefault()
        add(open && suggestions[active] ? suggestions[active] : query)
      }}
    >
      <label htmlFor="add-med" className="mb-2 block text-[15px] font-semibold text-ink print:hidden">
        Add a medicine or supplement
      </label>
      <div className="flex gap-2 print:hidden">
        <input
          id="add-med"
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, suggestions.length - 1))
            else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
            else if (e.key === 'Escape') setOpen(false)
            else return
            e.preventDefault()
          }}
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-controls="med-suggestions"
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. Lipitor, metformin, fish oil"
          className="h-14 min-w-0 flex-1 rounded-full bg-white px-5 text-[18px] text-ink outline-none ring-1 ring-control focus:ring-2 focus:ring-action"
        />
        <button type="submit" disabled={!query.trim() || adding} className="flex h-14 items-center gap-1.5 rounded-full bg-action px-6 text-[17px] text-white hover:bg-[#0077ed] disabled:opacity-50">
          {adding ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />} Add
        </button>
      </div>
      {open && suggestions.length > 0 && (
        <ul id="med-suggestions" role="listbox" className="absolute inset-x-0 top-[96px] z-20 rounded-[24px] bg-white p-2 shadow-[0_20px_50px_rgba(0,0,0,0.12)] ring-1 ring-control">
          {suggestions.map((s, i) => (
            <li key={s} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => add(s)}
                className={`w-full rounded-[16px] px-4 py-3 text-left text-[17px] text-ink ${i === active ? 'bg-tint-blue' : ''}`}
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="mt-2 text-[15px] text-muted print:hidden">{note}</p>}
    </form>
  )
}

/* ---------- results ---------- */

function Summary({ serious, caution, count, foods }: { serious: number; caution: number; count: number; foods: number }) {
  if (count < 2 && !foods) {
    return <p className="mt-4 text-[17px] text-muted">Add at least one more medicine to check how they work together.</p>
  }
  if (!serious && !caution) {
    return (
      <div className="mt-4 flex items-start gap-3 rounded-[22px] bg-tint-green p-5">
        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-good" />
        <p className="text-[17px] leading-[1.5] text-ink">
          <span className="font-semibold">Nothing found between these medicines in their FDA labels.</span> That's good news, but labels
          don't list everything, so keep your pharmacist in the loop.
        </p>
      </div>
    )
  }
  return (
    <div className="mt-4 flex flex-wrap gap-3">
      {serious > 0 && (
        <span className="flex items-center gap-2 rounded-full bg-[#fdecef] px-4 py-2 text-[16px] font-semibold text-[#b3261e]">
          <ShieldAlert className="h-5 w-5" /> {serious} to talk about soon
        </span>
      )}
      {caution > 0 && (
        <span className="flex items-center gap-2 rounded-full bg-tint-orange px-4 py-2 text-[16px] font-semibold text-launch">
          <AlertTriangle className="h-5 w-5" /> {caution} to ask about
        </span>
      )}
    </div>
  )
}

const tone = (s: 'serious' | 'caution') =>
  s === 'serious'
    ? { ring: 'ring-[#f3b8c0]', badge: 'bg-[#fdecef] text-[#b3261e]', label: 'Talk to your pharmacist or doctor soon', Icon: ShieldAlert }
    : { ring: 'ring-[#f5d0b0]', badge: 'bg-tint-orange text-launch', label: 'Ask your pharmacist', Icon: AlertTriangle }

function PairCard({ p, nameOf }: { p: PairFinding; nameOf: (id: string) => string }) {
  const [more, setMore] = useState(false)
  const t = tone(p.severity)
  const [first, ...rest] = p.evidence
  return (
    <article className={`rounded-[24px] bg-white p-5 ring-1 sm:p-6 ${t.ring} print:break-inside-avoid`}>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold ${t.badge}`}>
        <t.Icon className="h-4 w-4" /> {t.label}
      </span>
      <h3 className="mt-3 text-[21px] font-semibold text-ink">
        {nameOf(p.a)} + {nameOf(p.b)}
      </h3>
      {p.effects.length > 0 && (
        <p className="mt-1 text-[17px] text-ink">
          Taken together, they may raise the risk of <span className="font-semibold">{joinWords(p.effects)}</span>.
        </p>
      )}
      <Quote e={first} />
      {rest.length > 0 && (
        <>
          <button onClick={() => setMore((m) => !m)} aria-expanded={more} className="mt-3 flex items-center gap-1 text-[15px] text-link hover:underline print:hidden">
            {more ? 'Less' : 'More'} from the labels <ChevronDown className={`h-4 w-4 transition-transform ${more ? 'rotate-180' : ''}`} />
          </button>
          {more && rest.map((e, i) => <Quote key={i} e={e} />)}
        </>
      )}
    </article>
  )
}

function Duplicate({ d, nameOf }: { d: DuplicateFinding; nameOf: (id: string) => string }) {
  const t = tone(d.severity)
  return (
    <article className={`rounded-[24px] bg-white p-5 ring-1 sm:p-6 ${t.ring} print:break-inside-avoid`}>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold ${t.badge}`}>
        <Copy className="h-4 w-4" /> {d.sameIngredient ? 'Same ingredient twice' : 'Same type of medicine'}
      </span>
      <h3 className="mt-3 text-[21px] font-semibold text-ink">
        {nameOf(d.a)} + {nameOf(d.b)}
      </h3>
      <p className="mt-1 text-[17px] leading-[1.5] text-ink">
        {d.sameIngredient
          ? `Both contain ${d.what}. Taking both can add up to more than the safe amount. Check with your pharmacist.`
          : `Both are the same kind of medicine (${d.what.toLowerCase()}). Ask whether you need both.`}
      </p>
    </article>
  )
}

function Food({ f, nameOf }: { f: FoodFinding; nameOf: (id: string) => string }) {
  return (
    <article className="rounded-[24px] bg-white p-5 sm:p-6 print:break-inside-avoid">
      <p className="flex items-center gap-2 text-[17px] font-semibold text-ink">
        <GlassWater className="h-5 w-5 text-action" /> {nameOf(f.med)} and {f.item}
      </p>
      <Quote e={f.evidence} />
    </article>
  )
}

function Quote({ e }: { e: PairFinding['evidence'][number] }) {
  return (
    <blockquote className="mt-3 rounded-[16px] bg-mist p-4 text-[15px] leading-[1.55] text-ink/90">
      “{e.text}”
      <footer className="mt-2 text-[13px] text-steel">
        FDA label for {e.fromMed} · {sectionName(e.section)}
      </footer>
    </blockquote>
  )
}

function Genes({ notes }: { notes: ReturnType<typeof geneNotes> }) {
  return (
    <section className="mt-12 rounded-[28px] bg-tint-purple p-6 sm:p-8 print:break-inside-avoid">
      <h2 className="flex items-center gap-2 font-display text-[24px] font-semibold text-ink sm:text-[28px]">
        <Dna className="h-6 w-6 text-purple" /> Your genes can change how these work
      </h2>
      <p className="mt-2 text-[17px] leading-[1.5] text-ink">
        Some people's bodies process these medicines faster or slower because of their genes. That can mean the medicine works less
        well or causes more side effects. A one-time cheek-swab test (a pharmacogenetic or "medication response" test) shows which
        applies to you. Ask your doctor whether it makes sense.
      </p>
      <ul className="mt-5 space-y-3">
        {notes.map((n) => (
          <li key={`${n.medId}${n.drug}`} className="rounded-[20px] bg-white p-4">
            <p className="text-[17px] font-semibold text-ink">
              {n.medName}
              {n.medName.toLowerCase() !== n.drug ? ` (${n.drug})` : ''}
            </p>
            <p className="text-[15px] text-muted">
              Gene{n.genes.length > 1 ? 's' : ''}: {n.genes.map((g) => g.gene).join(', ')}
              {n.genes.some((g) => /required/i.test(g.fdaLabel ?? '')) && ' · FDA label: testing required'}
            </p>
            {n.url && (
              <a href={n.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[14px] text-link hover:underline">
                Clinical guideline <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const joinWords = (w: string[]) => (w.length <= 1 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`)
