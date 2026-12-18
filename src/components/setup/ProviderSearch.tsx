import { useState, type FormEvent } from 'react'
import { Check, Loader2, MapPin, Phone, Plus, Search } from 'lucide-react'
import { formatPhone, searchProviders, type Provider } from '../../lib/npi'

const COPY = {
  doctor: {
    what: "Doctor's name, practice or specialty",
    hint: 'Try "cardiologist", "Dr. Patel" or "Tampa General"',
  },
  pharmacy: {
    what: 'Pharmacy name (optional)',
    hint: 'Try "Walgreens", "CVS" or "Publix", or leave it blank to see every pharmacy nearby',
  },
}

export default function ProviderSearch({
  mode,
  where,
  onWhere,
  selected,
  onAdd,
}: {
  mode: 'doctor' | 'pharmacy'
  where: string
  onWhere: (w: string) => void
  selected: Provider[]
  onAdd: (p: Provider) => void
}) {
  const [term, setTerm] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [results, setResults] = useState<Provider[]>([])

  async function run(e?: FormEvent) {
    e?.preventDefault()
    if (mode === 'doctor' && term.trim().length < 2) return
    if (!where.trim()) return
    setState('loading')
    try {
      setResults(await searchProviders(term, where, mode))
      setState('done')
    } catch {
      setState('error')
    }
  }

  const added = (p: Provider) => selected.some((s) => s.npi === p.npi)

  return (
    <div>
      <form onSubmit={run} className="grid gap-3 sm:grid-cols-[1fr_200px_auto]">
        <label className="relative block">
          <span className="sr-only">{COPY[mode].what}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-steel" />
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder={COPY[mode].what}
            className="h-12 w-full rounded-full bg-white pl-11 pr-4 text-[17px] text-ink outline-none ring-1 ring-control placeholder:text-steel focus:ring-2 focus:ring-action"
          />
        </label>
        <label className="relative block">
          <span className="sr-only">ZIP code or city</span>
          <MapPin className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-steel" />
          <input
            value={where}
            onChange={(e) => onWhere(e.target.value)}
            placeholder="ZIP or City, ST"
            className="h-12 w-full rounded-full bg-white pl-11 pr-4 text-[17px] text-ink outline-none ring-1 ring-control placeholder:text-steel focus:ring-2 focus:ring-action"
          />
        </label>
        <button
          type="submit"
          className="h-12 rounded-full bg-action px-6 text-[17px] text-white transition-colors hover:bg-[#0077ed] disabled:opacity-40"
          disabled={state === 'loading' || !where.trim() || (mode === 'doctor' && term.trim().length < 2)}
        >
          Search
        </button>
      </form>

      <div className="mt-5" aria-live="polite">
        {state === 'idle' && <p className="text-[15px] text-muted">{COPY[mode].hint}</p>}
        {state === 'loading' && (
          <p className="flex items-center gap-2 text-[15px] text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Looking that up…
          </p>
        )}
        {state === 'error' && (
          <p className="text-[15px] text-launch">The lookup didn't go through. Check your connection and try again.</p>
        )}
        {state === 'done' && results.length === 0 && (
          <p className="text-[15px] text-muted">
            No matches nearby. Try just the last name, a different spelling, or a wider area like "Tampa, FL".
          </p>
        )}
        {state === 'done' && results.length > 0 && (
          <ul className="max-h-[440px] space-y-2 overflow-y-auto rounded-[22px] bg-white p-2 ring-1 ring-control">
            {results.map((p) => (
              <li key={p.npi} className="flex items-start gap-4 rounded-[16px] p-3 hover:bg-mist">
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] font-semibold leading-snug text-ink">{p.name}</p>
                  {p.specialty && <p className="text-[13px] text-muted">{p.specialty}</p>}
                  <p className="mt-1 text-[13px] text-ink/80">
                    {p.address}, {p.city}, {p.state} {p.zip}
                  </p>
                  {p.phone && (
                    <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                      <Phone className="h-3 w-3" /> {formatPhone(p.phone)}
                    </p>
                  )}
                </div>
                {added(p) ? (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-tint-green px-4 py-2 text-[14px] font-semibold text-good">
                    <Check className="h-4 w-4" /> Added
                  </span>
                ) : (
                  <button
                    onClick={() => onAdd(p)}
                    className="flex shrink-0 items-center gap-1 rounded-full px-4 py-2 text-[14px] text-action ring-1 ring-action transition-colors hover:bg-tint-blue"
                  >
                    <Plus className="h-4 w-4" /> Add
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
