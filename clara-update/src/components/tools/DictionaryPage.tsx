import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookOpen, ChevronDown, ExternalLink, Loader2, Search, Volume2, X } from 'lucide-react'
import BuddyAvatar from '../BuddyAvatar'
import { DisclaimerCard } from '../Disclaimer'
import { SOURCES, getEntry, loadMeta, search, type Entry, type Hit } from '../../lib/dictionary'

const EXAMPLES = ['A1C', 'Echocardiogram', 'Benign', 'Edema', 'Ejection fraction', 'Colonoscopy', 'Neuropathy', 'Biopsy']

const queryFromHash = () => {
  const q = location.hash.match(/[?&]q=([^&]*)/)?.[1]
  return q ? decodeURIComponent(q.replace(/\+/g, ' ')) : ''
}

export default function DictionaryPage({ onAsk }: { onAsk: () => void }) {
  const [query, setQuery] = useState(queryFromHash)
  const [hits, setHits] = useState<Hit[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [searching, setSearching] = useState(false)
  const [entry, setEntry] = useState<Entry | null>(null)
  const [loadingEntry, setLoadingEntry] = useState(false)
  const [error, setError] = useState('')
  const [terms, setTerms] = useState<number>()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadMeta().then((m) => setTerms(m.terms)).catch(() => {})
    inputRef.current?.focus()
    // arriving with ?q= (shared link): look it up straight away
    const q = queryFromHash()
    if (q) search(q, 1).then((h) => h[0] && show(h[0])).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // suggestions as they type
  useEffect(() => {
    if (!query.trim()) {
      setHits([])
      return
    }
    let live = true
    setSearching(true)
    const t = setTimeout(() => {
      search(query)
        .then((h) => live && (setHits(h), setActive(0), setError('')))
        .catch(() => live && setError("The dictionary didn't load. Check your connection and try again."))
        .finally(() => live && setSearching(false))
    }, 120)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [query])

  async function show(hit: Hit) {
    setOpen(false)
    setQuery(hit.name)
    setLoadingEntry(true)
    try {
      const e = await getEntry(hit.id)
      setEntry(e)
      history.replaceState(null, '', `#/dictionary?q=${encodeURIComponent(hit.name)}`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError("That definition didn't load. Please try again.")
    } finally {
      setLoadingEntry(false)
    }
  }

  const pick = (word: string) => {
    setQuery(word)
    search(word, 1).then((h) => h[0] && show(h[0]))
  }

  return (
    <main className="min-h-screen bg-mist px-5 pb-24 pt-10 sm:px-8 sm:pt-14">
      <div className="mx-auto max-w-[760px]">
        <a href="#top" className="inline-flex items-center gap-1 text-[15px] text-link hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </a>

        <section className="mt-10">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white">
            <BookOpen className="h-5 w-5 text-action" />
          </span>
          <h1 className="mt-5 font-display text-[34px] font-semibold leading-[1.1] text-ink sm:text-[44px]">What does that word mean?</h1>
          <p className="mt-3 max-w-[600px] text-[17px] leading-[1.5] text-muted sm:text-[19px]">
            Type any word your doctor used. Plain-English definitions from the National Library of Medicine and the National Cancer
            Institute{terms ? `, ${terms.toLocaleString()} terms in all` : ''}.
          </p>
          <DisclaimerCard className="mt-6" />

          {/* search */}
          <div className="relative mt-8">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-steel" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setOpen(true)
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, hits.length - 1))
                else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
                else if (e.key === 'Enter' && hits[active]) show(hits[active])
                else if (e.key === 'Escape') setOpen(false)
                else return
                e.preventDefault()
              }}
              role="combobox"
              aria-expanded={open && hits.length > 0}
              aria-controls="dict-results"
              aria-label="Search the medical dictionary"
              autoComplete="off"
              spellCheck={false}
              placeholder="Try “echocardiogram” or “A1C”"
              className="h-16 w-full rounded-full bg-white pl-14 pr-14 text-[19px] text-ink shadow-[0_2px_12px_rgba(0,0,0,0.04)] outline-none ring-1 ring-control focus:ring-2 focus:ring-action"
            />
            {query && (
              <button
                onClick={() => {
                  setQuery('')
                  setEntry(null)
                  inputRef.current?.focus()
                  history.replaceState(null, '', '#/dictionary')
                }}
                aria-label="Clear search"
                className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-2 text-steel hover:bg-mist hover:text-ink"
              >
                {searching ? <Loader2 className="h-5 w-5 animate-spin" /> : <X className="h-5 w-5" />}
              </button>
            )}

            {open && query.trim() && (
              <ul id="dict-results" role="listbox" className="absolute inset-x-0 top-[72px] z-20 max-h-[420px] overflow-auto rounded-[24px] bg-white p-2 shadow-[0_20px_50px_rgba(0,0,0,0.12)] ring-1 ring-control">
                {hits.map((h, i) => (
                  <li key={h.id} role="option" aria-selected={i === active}>
                    <button
                      onMouseEnter={() => setActive(i)}
                      onClick={() => show(h)}
                      className={`flex w-full items-center justify-between gap-3 rounded-[16px] px-4 py-3 text-left text-[17px] ${i === active ? 'bg-tint-blue text-ink' : 'text-ink'}`}
                    >
                      <span>{h.name}</span>
                      {h.match === 'close' && <span className="text-[13px] text-muted">Did you mean?</span>}
                    </button>
                  </li>
                ))}
                {!searching && hits.length === 0 && !error && (
                  <li className="px-4 py-3 text-[15px] text-muted">
                    No match yet. Check the spelling, or{' '}
                    <button onClick={onAsk} className="text-link hover:underline">ask Clara</button>.
                  </li>
                )}
              </ul>
            )}
          </div>
          {error && <p className="mt-3 text-[15px] text-[#c4314b]" role="alert">{error}</p>}
        </section>

        {/* the definition */}
        {loadingEntry && (
          <div className="mt-10 flex items-center gap-2 text-[17px] text-muted">
            <Loader2 className="h-5 w-5 animate-spin" /> Looking it up…
          </div>
        )}
        {!loadingEntry && entry && <Definition entry={entry} onAsk={onAsk} />}

        {!entry && !loadingEntry && (
          <div className="mt-10">
            <p className="text-[15px] font-semibold text-ink">Words people look up a lot</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {EXAMPLES.map((w) => (
                <button key={w} onClick={() => pick(w)} className="rounded-full bg-white px-4 py-2.5 text-[15px] text-ink ring-1 ring-control hover:ring-steel">
                  {w}
                </button>
              ))}
            </div>
          </div>
        )}

        <Sources />
      </div>
    </main>
  )
}

function Definition({ entry, onAsk }: { entry: Entry; onAsk: () => void }) {
  const [more, setMore] = useState(false)
  const [first, ...others] = entry.definitions
  const audio = useRef<HTMLAudioElement | null>(null)
  if (!first) return null

  return (
    <article className="mt-10 rounded-[28px] bg-white p-6 sm:p-8" aria-live="polite">
      <h2 className="font-display text-[32px] font-semibold leading-tight text-ink sm:text-[40px]">{entry.name}</h2>
      {entry.say && (
        <p className="mt-1 flex items-center gap-2 text-[17px] text-muted">
          <span>{entry.say}</span>
          {entry.audio && (
            <button
              onClick={() => {
                audio.current ??= new Audio(entry.audio)
                audio.current.currentTime = 0
                audio.current.play().catch(() => {})
              }}
              className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[14px] text-link ring-1 ring-control hover:bg-tint-blue"
              aria-label={`Hear how to say ${entry.name}`}
            >
              <Volume2 className="h-4 w-4" /> Hear it
            </button>
          )}
        </p>
      )}
      {entry.alsoCalled.length > 0 && (
        <p className="mt-2 text-[15px] text-muted">
          Also called: <span className="text-ink">{entry.alsoCalled.slice(0, 5).join(', ')}</span>
        </p>
      )}

      <Body text={first.text} className="mt-5 text-[19px] leading-[1.55] text-ink" />
      <SourceLine def={first} />

      {others.length > 0 && (
        <div className="mt-6 border-t border-control pt-5">
          <button onClick={() => setMore((m) => !m)} aria-expanded={more} className="flex items-center gap-1 text-[16px] text-link hover:underline">
            {more ? 'Hide' : 'Show'} {others.length === 1 ? 'another definition' : `${others.length} more definitions`}
            <ChevronDown className={`h-4 w-4 transition-transform ${more ? 'rotate-180' : ''}`} />
          </button>
          {more &&
            others.map((d, i) => (
              <div key={i} className="mt-4 rounded-[18px] bg-mist p-4">
                <Body text={d.text} className="text-[16px] leading-[1.55] text-ink" />
                <SourceLine def={d} />
              </div>
            ))}
        </div>
      )}

      <div className="mt-7 flex items-start gap-3 rounded-[22px] bg-tint-blue p-5">
        <BuddyAvatar size={40} />
        <div>
          <p className="text-[15px] leading-[1.5] text-ink">
            <span className="font-semibold">Still not sure what it means for you?</span> Ask me, and bring the question to your next appointment.
          </p>
          <button onClick={onAsk} className="mt-2 text-[15px] font-semibold text-link hover:underline">
            Ask Clara
          </button>
        </div>
      </div>
    </article>
  )
}

/** Plain text with paragraphs and bullets. Never rendered as HTML. */
function Body({ text, className }: { text: string; className: string }) {
  return (
    <div className={className}>
      {text.split('\n\n').map((p, i) => (
        <p key={i} className={`${i ? 'mt-3' : ''} whitespace-pre-line`}>
          {p}
        </p>
      ))}
    </div>
  )
}

function SourceLine({ def }: { def: Entry['definitions'][number] }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[13px] text-steel">
      <span>Source: {def.source.name}</span>
      {def.url && (
        <a href={def.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-link hover:underline">
          Read more <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </p>
  )
}

function Sources() {
  return (
    <footer className="mt-16 border-t border-control pt-6 text-[13px] leading-[1.6] text-steel">
      <p>
        Definitions come from free U.S. government sources:{' '}
        {SOURCES.map((s, i) => (
          <span key={s.name}>
            <a href={s.home} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
              {s.name}
            </a>{' '}
            ({s.license}){i < SOURCES.length - 1 ? '; ' : '.'}
          </span>
        ))}{' '}
        These organizations don't endorse this site. Definitions are general information, not medical advice.
      </p>
    </footer>
  )
}
