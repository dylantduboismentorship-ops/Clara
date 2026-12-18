import { useState } from 'react'
import { BellRing, Check, ExternalLink, Pencil, Phone, RefreshCw } from 'lucide-react'
import type { Provider } from '../../lib/npi'
import type { Med } from '../../lib/meds/sources'
import { refillLink } from '../../lib/pharmacyLinks'
import { pickedUp, refillStatus, runsOutWords, shortDate, today, type Refill } from '../../lib/refills'

const SUPPLY_CHOICES = [30, 60, 90]

/** The refill line under one medicine: start tracking, see when it runs out, and mark progress. */
export function RefillLine({ med, pharmacies, onChange }: { med: Med; pharmacies: Provider[]; onChange: (r: Refill | undefined) => void }) {
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  const r = med.refill

  if (editing) {
    return (
      <RefillForm
        med={med}
        pharmacies={pharmacies}
        onCancel={() => setEditing(false)}
        onSave={(next) => {
          onChange(next)
          setEditing(false)
        }}
        onStop={r ? () => (onChange(undefined), setEditing(false)) : undefined}
      />
    )
  }

  if (!r) {
    return (
      <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 text-[15px] font-medium text-link hover:underline print:hidden">
        <RefreshCw className="h-4 w-4" /> Track refills
      </button>
    )
  }

  const s = refillStatus(r)
  const pharmacy = pharmacies.find((p) => p.npi === r.pharmacyNpi)
  const tel = pharmacy?.phone?.replace(/[^\d+]/g, '')
  const online = refillLink(pharmacy?.name)
  const due = s.stage === 'soon' || s.stage === 'out'
  const line = {
    ok: { dot: 'bg-good', text: `Runs out around ${shortDate(s.runsOut)} (${s.daysLeft} days left)` },
    soon: { dot: 'bg-launch', text: `Runs out ${runsOutWords(s.daysLeft)}. Time to ask for a refill.` },
    requested: { dot: 'bg-action', text: `Refill requested ${shortDate(r.requestedOn!)}. Tap “Picked it up” when you have it.` },
    out: { dot: 'bg-[#c4314b]', text: `Ran out around ${shortDate(s.runsOut)}. Tap “Picked it up” when you get more.` },
  }[s.stage]
  const meta = [
    pharmacy?.name,
    r.rxNumber && `Rx ${r.rxNumber}`,
    r.refillsLeft != null && r.refillsLeft > 0 && `${r.refillsLeft} refill${r.refillsLeft === 1 ? '' : 's'} left`,
  ].filter(Boolean)

  return (
    <div className="rounded-[18px] bg-mist p-4">
      <p className="flex items-start gap-2 text-[15px] font-medium leading-[1.45] text-ink">
        <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${line.dot}`} />
        {line.text}
      </p>
      {meta.length > 0 && <p className="mt-1 pl-4 text-[14px] text-muted">{meta.join(' · ')}</p>}
      {s.noRefillsLeft && s.stage !== 'ok' && (
        <p className="mt-1 pl-4 text-[14px] text-launch">No refills left on this prescription. Ask your doctor's office for a new one before you run out.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2 pl-4 print:hidden">
        {online && due && (
          <a
            href={online.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              // the chain's page asks for the Rx number, so have it ready to paste
              if (r.rxNumber && navigator.clipboard) navigator.clipboard.writeText(r.rxNumber).then(() => setCopied(true), () => {})
            }}
            className="flex items-center gap-1.5 rounded-full bg-action px-4 py-2 text-[14px] text-white hover:bg-[#0077ed]"
          >
            <ExternalLink className="h-4 w-4" /> Refill online at {online.chain}
          </a>
        )}
        {tel && s.stage !== 'ok' && (
          <a href={`tel:${tel}`} className={online && due ? pill : 'flex items-center gap-1.5 rounded-full bg-action px-4 py-2 text-[14px] text-white hover:bg-[#0077ed]'}>
            <Phone className="h-4 w-4" /> Call {pharmacy!.name}
          </a>
        )}
        {(s.stage === 'soon' || s.stage === 'out') && (
          <button onClick={() => onChange({ ...r, requestedOn: today() })} className={pill}>
            <BellRing className="h-4 w-4" /> I asked for it
          </button>
        )}
        {s.stage !== 'ok' && (
          <button onClick={() => onChange(pickedUp(r))} className={pill}>
            <Check className="h-4 w-4" /> Picked it up
          </button>
        )}
        <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[14px] text-link hover:underline">
          <Pencil className="h-4 w-4" /> Edit
        </button>
      </div>
      {online && due && (
        <p className="mt-2 pl-4 text-[13px] leading-[1.5] text-muted print:hidden" aria-live="polite">
          {copied
            ? `Rx number ${r.rxNumber} copied. Paste it on the ${online.chain} page.`
            : `Opens ${online.chain}'s own site. You place the refill there${r.rxNumber ? `, and Clara copies your Rx number for you` : ''}.`}
        </p>
      )}
    </div>
  )
}

const pill = 'flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[14px] text-ink ring-1 ring-control hover:ring-action'
const field = 'h-11 w-full rounded-full bg-white px-4 text-[16px] text-ink outline-none ring-1 ring-control focus:ring-2 focus:ring-action'

function RefillForm({
  med,
  pharmacies,
  onSave,
  onCancel,
  onStop,
}: {
  med: Med
  pharmacies: Provider[]
  onSave: (r: Refill) => void
  onCancel: () => void
  onStop?: () => void
}) {
  const r = med.refill
  const [pharmacyNpi, setPharmacy] = useState(r?.pharmacyNpi ?? (pharmacies.length === 1 ? pharmacies[0].npi : ''))
  const [rxNumber, setRx] = useState(r?.rxNumber ?? '')
  const [days, setDays] = useState(String(r?.daysSupply ?? 30))
  const [lastFilled, setLast] = useState(r?.lastFilled ?? today())
  const [left, setLeft] = useState(r?.refillsLeft != null ? String(r.refillsLeft) : '')

  const daysSupply = Number(days)
  const valid = Number.isInteger(daysSupply) && daysSupply >= 1 && daysSupply <= 365 && /^\d{4}-\d{2}-\d{2}$/.test(lastFilled) && lastFilled <= today()
  const id = (k: string) => `refill-${med.id}-${k}`

  return (
    <form
      className="rounded-[18px] bg-mist p-4 sm:p-5 print:hidden"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        const refillsLeft = left.trim() === '' ? undefined : Math.min(99, Math.max(0, Math.round(Number(left))))
        onSave({
          daysSupply,
          lastFilled,
          ...(pharmacyNpi ? { pharmacyNpi } : {}),
          ...(rxNumber.trim() ? { rxNumber: rxNumber.trim().slice(0, 40) } : {}),
          ...(refillsLeft != null && !Number.isNaN(refillsLeft) ? { refillsLeft } : {}),
          ...(r?.requestedOn && r.lastFilled === lastFilled ? { requestedOn: r.requestedOn } : {}),
        })
      }}
    >
      <p className="text-[16px] font-semibold text-ink">Track refills for {med.name}</p>
      <p className="mt-1 text-[14px] leading-[1.5] text-muted">Everything you need is on the pharmacy label.</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={id('last')} className="mb-1.5 block text-[14px] font-medium text-ink">Last filled</label>
          <input id={id('last')} type="date" max={today()} value={lastFilled} onChange={(e) => setLast(e.target.value)} className={field} required />
        </div>
        <div>
          <label htmlFor={id('days')} className="mb-1.5 block text-[14px] font-medium text-ink">How many days it lasts</label>
          <div className="flex min-w-0 gap-2">
            <input
              id={id('days')}
              inputMode="numeric"
              value={days}
              onChange={(e) => setDays(e.target.value.replace(/\D/g, '').slice(0, 3))}
              className="h-11 w-[72px] shrink-0 rounded-full bg-white px-4 text-center text-[16px] text-ink outline-none ring-1 ring-control focus:ring-2 focus:ring-action"
              required
            />
            {SUPPLY_CHOICES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setDays(String(n))}
                aria-pressed={daysSupply === n}
                className={`h-11 min-w-0 flex-1 rounded-full text-[15px] ring-1 ${daysSupply === n ? 'bg-action text-white ring-action' : 'bg-white text-ink ring-control'}`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor={id('pharmacy')} className="mb-1.5 block text-[14px] font-medium text-ink">Pharmacy</label>
          {pharmacies.length ? (
            <select id={id('pharmacy')} value={pharmacyNpi} onChange={(e) => setPharmacy(e.target.value)} className={field}>
              <option value="">Not listed</option>
              {pharmacies.map((p) => (
                <option key={p.npi} value={p.npi}>
                  {p.name}
                  {p.city ? `, ${p.city}` : ''}
                </option>
              ))}
            </select>
          ) : (
            <p className="flex h-11 items-center text-[14px] text-muted">
              <a href="#/setup" className="font-medium text-link hover:underline">Add your pharmacy in My setup</a>
            </p>
          )}
        </div>
        <div>
          <label htmlFor={id('rx')} className="mb-1.5 block text-[14px] font-medium text-ink">Rx number (optional)</label>
          <input id={id('rx')} value={rxNumber} onChange={(e) => setRx(e.target.value)} placeholder="e.g. 1234567" maxLength={40} className={field} />
        </div>
        <div>
          <label htmlFor={id('left')} className="mb-1.5 block text-[14px] font-medium text-ink">Refills left (optional)</label>
          <input
            id={id('left')}
            inputMode="numeric"
            value={left}
            onChange={(e) => setLeft(e.target.value.replace(/\D/g, '').slice(0, 2))}
            placeholder="Not sure"
            className={field}
          />
        </div>
      </div>

      {!valid && lastFilled > today() && <p className="mt-3 text-[14px] text-[#c4314b]">The last fill date can't be in the future.</p>}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={!valid} className="rounded-full bg-action px-5 py-2.5 text-[15px] text-white hover:bg-[#0077ed] disabled:opacity-50">
          Save
        </button>
        <button type="button" onClick={onCancel} className="rounded-full px-4 py-2.5 text-[15px] text-link hover:underline">
          Cancel
        </button>
        {onStop && (
          <button type="button" onClick={onStop} className="ml-auto rounded-full px-4 py-2.5 text-[15px] text-steel hover:text-ink hover:underline">
            Stop tracking
          </button>
        )}
      </div>
    </form>
  )
}

/** One line under the list: whether Clara can text about refills, and what's missing if not. */
export function RefillTextsNote({
  signedIn,
  plan,
  canText,
}: {
  signedIn: boolean
  plan: 'free' | 'individual' | 'family' | null
  canText: boolean
}) {
  const [text, link] = !signedIn
    ? ['Sign in and Clara will text you about a week before a tracked medicine runs out.', null]
    : plan === 'free'
      ? ['Refill texts come with the Individual and Family plans.', { href: '#pricing', label: 'See plans' }]
      : !canText
        ? ['Add your mobile number in My setup to get a text before a medicine runs out.', { href: '#/setup', label: 'Open My setup' }]
        : plan === 'family'
          ? ["Clara will text you, and the family members you've added, about a week before a tracked medicine runs out.", { href: '#/family', label: 'Family alerts' }]
          : ['Clara will text you about a week before a tracked medicine runs out.', null]
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-2 text-[14px] leading-[1.5] text-muted print:hidden">
      <BellRing className="h-4 w-4 text-action" /> {text}
      {link && (
        <a href={link.href} className="font-medium text-link hover:underline">
          {link.label}
        </a>
      )}
    </p>
  )
}
