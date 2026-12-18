import { useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  Bell,
  CalendarCheck,
  CalendarPlus,
  Check,
  ChevronRight,
  CircleCheck,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Pill,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import BuddyAvatar from '../BuddyAvatar'
import ProviderSearch from './ProviderSearch'
import { useCareTeam, type Appointment, type CareTeam, type Channel, type SyncState } from '../../lib/careTeam'
import { SMS_CONSENT, toE164 } from '../../lib/auth'
import { accountsEnabled } from '../../lib/supabase'
import { SignInPanel } from '../SignIn'
import { CALENDAR_APPS, REMINDERS, addToCalendar, type ReminderId } from '../../lib/calendar'
import { formatPhone, type Provider } from '../../lib/npi'

const STEPS = ['Doctors', 'Pharmacy', 'Reminders', 'Appointments'] as const

const CHANNELS: { id: Channel; label: string; icon: typeof Phone }[] = [
  { id: 'text', label: 'Text message', icon: MessageSquare },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'call', label: 'Phone call', icon: Phone },
]

export default function SetupFlow({ onAsk }: { onAsk: () => void }) {
  const [team, update, account] = useCareTeam()
  const [step, setStep] = useState(0)
  const go = (n: number) => {
    setStep(n)
    window.scrollTo({ top: 0 })
  }

  return (
    <main className="min-h-screen bg-mist px-5 pb-24 pt-10 sm:px-8 sm:pt-14">
      <div className="mx-auto max-w-[760px]">
        <div className="flex items-center justify-between gap-4">
          <a href="#top" className="inline-flex items-center gap-1 text-[15px] text-link hover:underline">
            <ArrowLeft className="h-4 w-4" /> Back to home
          </a>
          {account.signedIn && <SyncBadge state={account.sync} />}
        </div>

        {step < STEPS.length && (
          <ol className="mt-8 grid grid-cols-4 gap-2" aria-label="Setup steps">
            {STEPS.map((s, i) => (
              <li key={s}>
                <button onClick={() => go(i)} className="w-full text-left">
                  <span className={`block h-1.5 rounded-full ${i <= step ? 'bg-action' : 'bg-control'}`} />
                  <span className={`mt-2 block text-[12px] sm:text-[13px] ${i === step ? 'font-semibold text-ink' : 'text-muted'}`}>
                    {i + 1}. {s}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}

        {step === 0 && (
          <Step
            icon={<Stethoscope className="h-5 w-5 text-action" />}
            title="Who are your doctors?"
            lead="Search by name, practice or specialty, then tap Add. Add everyone you see, and Clara keeps them all on the same page."
          >
            <ProviderSearch
              mode="doctor"
              where={team.where}
              onWhere={(where) => update({ where })}
              selected={team.doctors}
              onAdd={(p) => update((t) => ({ doctors: [...t.doctors, p] }))}
            />
            <Linked
              title="Your doctors"
              empty="No doctors added yet."
              items={team.doctors}
              onRemove={(npi) => update((t) => ({ doctors: t.doctors.filter((d) => d.npi !== npi) }))}
            />
            <Nav next="Next: your pharmacy" onNext={() => go(1)} skip={!team.doctors.length} />
          </Step>
        )}

        {step === 1 && (
          <Step
            icon={<Pill className="h-5 w-5 text-purple" />}
            title="Which pharmacy do you use?"
            lead="Clara sends your refill requests here, then lets you know when they're being filled and when they're ready for pickup."
          >
            <ProviderSearch
              mode="pharmacy"
              where={team.where}
              onWhere={(where) => update({ where })}
              selected={team.pharmacies}
              onAdd={(p) => update((t) => ({ pharmacies: [...t.pharmacies, p] }))}
            />
            <Linked
              title="Your pharmacy"
              empty="No pharmacy added yet."
              items={team.pharmacies}
              onRemove={(npi) => update((t) => ({ pharmacies: t.pharmacies.filter((d) => d.npi !== npi) }))}
            />
            <Nav back={() => go(0)} next="Next: reminders" onNext={() => go(2)} skip={!team.pharmacies.length} />
          </Step>
        )}

        {step === 2 && (
          <Step
            icon={<Bell className="h-5 w-5 text-launch" />}
            title="How should Clara keep you on track?"
            lead="Every appointment Clara books goes straight onto your calendar, with reminders when you want them."
          >
            <h3 className="text-[19px] font-semibold text-ink">Which calendar do you use?</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {CALENDAR_APPS.map((c) => (
                <Choice key={c.id} on={team.calendar === c.id} onClick={() => update({ calendar: c.id })}>
                  <span className="block text-[17px] font-semibold text-ink">{c.label}</span>
                  <span className="block text-[13px] text-muted">{c.hint}</span>
                </Choice>
              ))}
            </div>

            <h3 className="mt-10 text-[19px] font-semibold text-ink">When should Clara remind you?</h3>
            <p className="mt-1 text-[15px] text-muted">Pick as many as you like.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {REMINDERS.map((r) => (
                <Chip
                  key={r.id}
                  on={team.reminders.includes(r.id)}
                  onClick={() => update((t) => ({ reminders: toggle(t.reminders, r.id) as ReminderId[] }))}
                >
                  {r.label}
                </Chip>
              ))}
            </div>

            <h3 className="mt-10 text-[19px] font-semibold text-ink">How should Clara reach you?</h3>
            <p className="mt-1 text-[15px] text-muted">
              For reminders, refill updates and anything Clara needs your okay on.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {CHANNELS.map((c) => (
                <Chip key={c.id} on={team.channels.includes(c.id)} onClick={() => update((t) => ({ channels: toggle(t.channels, c.id) as Channel[] }))}>
                  <c.icon className="h-4 w-4" /> {c.label}
                </Chip>
              ))}
            </div>
            {team.channels.includes('text') && <TextDetails team={team} update={update} />}
            <Nav back={() => go(1)} next="Next: appointments" onNext={() => go(3)} />
          </Step>
        )}

        {step === 3 && (
          <Step
            icon={<CalendarCheck className="h-5 w-5 text-good" />}
            title="Any appointments coming up?"
            lead="Add the ones already on the books. From now on you can just tell Clara, and she books it and puts it on your calendar."
          >
            <AppointmentForm doctors={team.doctors} onAdd={(a) => update((t) => ({ appointments: [...t.appointments, a].sort(byDate) }))} />

            {team.appointments.length > 0 && (
              <ul className="mt-6 space-y-3">
                {team.appointments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-4 rounded-[22px] bg-white p-5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] font-semibold text-ink">{a.title}</p>
                      <p className="text-[14px] text-muted">
                        {new Date(`${a.date}T${a.time}`).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </p>
                    </div>
                    <button
                      onClick={() => addToCalendar(team.calendar ?? 'apple', a, team.reminders)}
                      className="flex items-center gap-1.5 rounded-full bg-action px-4 py-2 text-[14px] text-white hover:bg-[#0077ed]"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      Add to {CALENDAR_APPS.find((c) => c.id === (team.calendar ?? 'apple'))?.label}
                    </button>
                    <button
                      onClick={() => update((t) => ({ appointments: t.appointments.filter((x) => x.id !== a.id) }))}
                      aria-label={`Remove ${a.title}`}
                      className="rounded-full p-2 text-steel hover:bg-mist hover:text-ink"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-8 flex items-start gap-3 rounded-[22px] bg-tint-blue p-5">
              <BuddyAvatar size={40} />
              <p className="text-[15px] leading-[1.5] text-ink">
                <span className="font-semibold">Or just tell me.</span> "Book me with my cardiologist next Thursday
                morning." I'll find a time that works, book it with the office, put it on your calendar and remind you.
              </p>
            </div>
            <Nav back={() => go(2)} next="Finish setup" onNext={() => go(4)} />
          </Step>
        )}

        {step === 4 && <Done team={team} account={account} onAsk={onAsk} onEdit={() => go(0)} />}
      </div>
    </main>
  )
}

/* ---------- pieces ---------- */

function Step({ icon, title, lead, children }: { icon: ReactNode; title: string; lead: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white">{icon}</span>
      <h1 className="mt-5 font-display text-[34px] font-semibold leading-[1.1] text-ink sm:text-[44px]">{title}</h1>
      <p className="mt-3 max-w-[600px] text-[17px] leading-[1.5] text-muted sm:text-[19px]">{lead}</p>
      <div className="mt-8">{children}</div>
    </section>
  )
}

function Linked({ title, empty, items, onRemove }: { title: string; empty: string; items: Provider[]; onRemove: (npi: string) => void }) {
  return (
    <div className="mt-10">
      <h3 className="text-[19px] font-semibold text-ink">
        {title} {items.length > 0 && <span className="text-muted">({items.length})</span>}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-[15px] text-muted">{empty}</p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {items.map((p) => (
            <li key={p.npi} className="relative rounded-[22px] bg-white p-5 pr-12">
              <p className="text-[17px] font-semibold leading-snug text-ink">{p.name}</p>
              {p.specialty && <p className="text-[13px] text-muted">{p.specialty}</p>}
              <p className="mt-1 text-[13px] text-ink/80">
                {p.address}, {p.city}
              </p>
              {p.phone && <p className="text-[13px] text-muted">{formatPhone(p.phone)}</p>}
              <button
                onClick={() => onRemove(p.npi)}
                aria-label={`Remove ${p.name}`}
                className="absolute right-3 top-3 rounded-full p-1.5 text-steel hover:bg-mist hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Nav({ back, next, onNext, skip }: { back?: () => void; next: string; onNext: () => void; skip?: boolean }) {
  return (
    <div className="mt-12 flex flex-wrap items-center gap-4">
      <button onClick={onNext} className="flex items-center gap-1 rounded-full bg-action px-7 py-3.5 text-[17px] text-white hover:bg-[#0077ed]">
        {skip ? 'Skip for now' : next} <ChevronRight className="h-4 w-4" />
      </button>
      {back && (
        <button onClick={back} className="text-[17px] text-link hover:underline">
          Back
        </button>
      )}
    </div>
  )
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`relative rounded-[22px] bg-white p-4 text-left transition ${on ? 'ring-2 ring-action' : 'ring-1 ring-control hover:ring-steel'}`}
    >
      {children}
      {on && <Check className="absolute right-3 top-3 h-4 w-4 text-action" />}
    </button>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[15px] transition ${
        on ? 'bg-action text-white' : 'bg-white text-ink ring-1 ring-control hover:ring-steel'
      }`}
    >
      {on && <Check className="h-4 w-4" />}
      {children}
    </button>
  )
}

function AppointmentForm({ doctors, onAdd }: { doctors: Provider[]; onAdd: (a: Appointment) => void }) {
  const today = new Date().toISOString().slice(0, 10)
  const [who, setWho] = useState(doctors[0]?.npi ?? '')
  const [other, setOther] = useState('')
  const [reason, setReason] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('10:00')
  const doc = doctors.find((d) => d.npi === who)
  const name = doc?.name ?? other.trim()
  const ok = !!date && !!time && !!name

  const field = 'h-12 w-full rounded-full bg-white px-4 text-[17px] text-ink outline-none ring-1 ring-control focus:ring-2 focus:ring-action'
  return (
    <form
      className="grid gap-3 rounded-[28px] bg-white p-5 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ok) return
        onAdd({
          id: crypto.randomUUID(),
          providerNpi: doc?.npi,
          reason,
          title: `${reason.trim() || 'Appointment'} with ${name}`,
          date,
          time,
          minutes: 60,
          location: doc ? `${doc.name}, ${doc.address}, ${doc.city}, ${doc.state} ${doc.zip}` : undefined,
          notes: [doc?.phone && `Office: ${formatPhone(doc.phone)}`, 'Added by Clara'].filter(Boolean).join('\n'),
        })
        setReason('')
        setDate('')
      }}
    >
      <label className="block sm:col-span-2">
        <span className="mb-1.5 block text-[14px] font-semibold text-ink">Who is it with?</span>
        <select value={who} onChange={(e) => setWho(e.target.value)} className={field}>
          {doctors.map((d) => (
            <option key={d.npi} value={d.npi}>
              {d.name}
              {d.specialty ? ` (${d.specialty})` : ''}
            </option>
          ))}
          <option value="">Someone else</option>
        </select>
      </label>
      {!doc && (
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-[14px] font-semibold text-ink">Doctor or office name</span>
          <input value={other} onChange={(e) => setOther(e.target.value)} className={field} placeholder="Dr. Rivera" />
        </label>
      )}
      <label className="block sm:col-span-2">
        <span className="mb-1.5 block text-[14px] font-semibold text-ink">What's it for? (optional)</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} className={field} placeholder="Follow-up visit" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[14px] font-semibold text-ink">Date</span>
        <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[14px] font-semibold text-ink">Time</span>
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
      </label>
      <button
        type="submit"
        disabled={!ok}
        className="h-12 rounded-full px-6 text-[17px] text-action ring-1 ring-action transition-colors hover:bg-tint-blue disabled:opacity-40 sm:col-span-2"
      >
        Add appointment
      </button>
    </form>
  )
}

function Done({
  team,
  account,
  onAsk,
  onEdit,
}: {
  team: CareTeam
  account: ReturnType<typeof useCareTeam>[2]
  onAsk: () => void
  onEdit: () => void
}) {
  const cal = CALENDAR_APPS.find((c) => c.id === team.calendar)?.label ?? 'Calendar'
  const reminders = REMINDERS.filter((r) => team.reminders.includes(r.id)).map((r) => r.label)
  const asks = [
    'Book me with my cardiologist next Thursday morning.',
    'Move my Friday appointment to sometime next week.',
    team.pharmacies[0] ? `Refill my blood pressure medicine at ${team.pharmacies[0].name}.` : 'Refill my blood pressure medicine.',
    "When's my next appointment?",
  ]
  return (
    <section className="mt-12 text-center">
      <BuddyAvatar size={96} className="mx-auto" />
      <h1 className="mt-6 font-display text-[40px] font-semibold leading-[1.08] text-ink sm:text-[52px]">Clara's ready.</h1>
      <p className="mx-auto mt-3 max-w-[520px] text-[19px] text-muted">Here's what she's keeping track of for you.</p>

      <div className="mt-10 grid gap-3 text-left sm:grid-cols-3">
        <Summary icon={<Stethoscope className="h-5 w-5 text-action" />} label="Doctors" value={team.doctors.length ? `${team.doctors.length} linked` : 'None yet'} />
        <Summary icon={<Pill className="h-5 w-5 text-purple" />} label="Pharmacy" value={team.pharmacies[0]?.name ?? 'None yet'} />
        <Summary icon={<Bell className="h-5 w-5 text-launch" />} label={cal} value={reminders.length ? reminders.join(' · ') : 'No reminders'} />
      </div>

      {accountsEnabled && !account.signedIn && (
        <div className="mx-auto mt-10 max-w-[520px] rounded-[28px] bg-white p-6 text-left sm:p-8">
          <h2 className="text-[21px] font-semibold text-ink">Save your setup</h2>
          <p className="mb-5 mt-1 text-[15px] leading-[1.5] text-muted">
            Create your free account so Clara can send your reminders and you can pick up on any phone or computer.
          </p>
          <SignInPanel />
        </div>
      )}

      <div className="mt-10 rounded-[28px] bg-white p-6 text-left sm:p-8">
        <h2 className="text-[21px] font-semibold text-ink">Things you can ask Clara now</h2>
        <ul className="mt-4 space-y-3">
          {asks.map((a) => (
            <li key={a} className="rounded-[18px] bg-mist px-4 py-3 text-[17px] text-ink">"{a}"</li>
          ))}
        </ul>
      </div>

      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <button onClick={onAsk} className="rounded-full bg-action px-7 py-3.5 text-[17px] text-white hover:bg-[#0077ed]">
          Ask Clara something
        </button>
        <button onClick={onEdit} className="rounded-full px-7 py-3.5 text-[17px] text-action ring-1 ring-action hover:bg-tint-blue">
          Edit my setup
        </button>
      </div>
      <p className="mx-auto mt-6 max-w-[520px] text-[13px] text-steel">
        {account.signedIn
          ? `Saved to your account (${account.email}). Nothing has been sent to any doctor or pharmacy.`
          : 'Your setup is saved on this device. Nothing has been sent to any doctor or pharmacy.'}
      </p>
    </section>
  )
}

function TextDetails({ team, update }: { team: CareTeam; update: ReturnType<typeof useCareTeam>[1] }) {
  const [phone, setPhone] = useState(team.phone ? formatPhone(team.phone.slice(-10)) : '')
  const e164 = toE164(phone)
  const bad = phone.replace(/\D/g, '').length >= 10 && !e164
  const field = 'h-12 w-full rounded-full bg-white px-4 text-[17px] text-ink outline-none ring-1 ring-control focus:ring-2 focus:ring-action'
  return (
    <div className="mt-6 grid gap-3 rounded-[28px] bg-white p-5 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1.5 block text-[14px] font-semibold text-ink">What should Clara call you?</span>
        <input value={team.name} onChange={(e) => update({ name: e.target.value })} autoComplete="name" className={field} placeholder="Pat Lee" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[14px] font-semibold text-ink">Mobile number for texts</span>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value)
            const n = toE164(e.target.value)
            update((t) => ({ phone: n ?? '', smsOptIn: n ? t.smsOptIn : false }))
          }}
          className={field}
          placeholder="(813) 555-0123"
        />
        {bad && <span className="mt-1 block text-[13px] text-[#c4314b]">Please enter a 10-digit US mobile number.</span>}
      </label>
      <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
        <input
          type="checkbox"
          checked={team.smsOptIn && !!e164}
          disabled={!e164}
          onChange={(e) => update({ smsOptIn: e.target.checked })}
          className="mt-1 h-5 w-5 shrink-0 accent-[#0071e3]"
        />
        <span className={`text-[14px] leading-[1.5] ${e164 ? 'text-ink' : 'text-steel'}`}>{SMS_CONSENT}</span>
      </label>
    </div>
  )
}

function SyncBadge({ state }: { state: SyncState }) {
  const label = { device: '', loading: 'Loading your setup…', saving: 'Saving…', saved: 'Saved to your account', error: "Couldn't save. We'll try again on your next change." }[state]
  if (!label) return null
  return (
    <span className={`flex items-center gap-1.5 text-[13px] ${state === 'error' ? 'text-[#c4314b]' : 'text-muted'}`} role="status">
      {state === 'saved' ? <CircleCheck className="h-4 w-4 text-good" /> : state !== 'error' && <Loader2 className="h-4 w-4 animate-spin" />}
      {label}
    </span>
  )
}

function Summary({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-[22px] bg-white p-5">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mist">{icon}</span>
      <p className="mt-3 text-[13px] text-muted">{label}</p>
      <p className="text-[17px] font-semibold leading-snug text-ink">{value}</p>
    </div>
  )
}

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
const byDate = (a: Appointment, b: Appointment) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)
