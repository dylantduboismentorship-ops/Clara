import { useEffect, useState } from 'react'
import { Check, Copy, Loader2, MessageSquare, Plus, Share2, Trash2, Users } from 'lucide-react'
import { AccountGate, ToolShell } from './ToolShell'
import { useSession } from '../../lib/auth'
import { BillingNotReady, openBilling, useMyPlan } from '../../lib/billing'
import { MAX_FAMILY, addFamily, inviteLink, listFamily, memberState, removeFamily, setAlerts, type FamilyMember } from '../../lib/family'
import { ALERT_LABELS, type FamilyAlert } from '../../content/family'
import { prettyPhone } from '../../lib/phone'

const ALERTS: FamilyAlert[] = ['appointments', 'refills']

/** #/family: the people Clara texts alongside the account holder (Family plan). */
export default function FamilyPage() {
  return (
    <ToolShell
      icon={<Users className="h-5 w-5 text-purple" />}
      title="Keep your family in the loop."
      intro="Add up to 5 people. Clara texts them before your appointments and when a medicine is about to run out, so you're not the only one keeping track."
      notice={false}
    >
      <AccountGate why="Sign in to add the family members Clara should text.">
        <Family />
      </AccountGate>
    </ToolShell>
  )
}

function Family() {
  const { user } = useSession()
  const mine = useMyPlan(user?.id)
  const [members, setMembers] = useState<FamilyMember[] | null>(null)
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState<string | null>(null)

  useEffect(() => {
    listFamily()
      .then(setMembers)
      .catch((e) => setError((e as Error).message))
  }, [])

  if (!mine || (!members && !error)) {
    return (
      <p className="mt-8 flex items-center gap-2 text-[17px] text-muted">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading…
      </p>
    )
  }

  const family = mine.plan === 'family'

  return (
    <div className="mt-8 space-y-6">
      <Privacy />
      {!family && <Upgrade paid={mine.plan !== 'free'} hasMembers={!!members?.length} />}
      {error && <p className="text-[15px] text-[#c4314b]">{error}</p>}

      {members?.map((m) => (
        <Member
          key={m.id}
          m={m}
          open={fresh === m.id}
          onChange={(next) => setMembers((all) => all!.map((x) => (x.id === next.id ? next : x)))}
          onRemove={() => setMembers((all) => all!.filter((x) => x.id !== m.id))}
        />
      ))}

      {family && members && members.length < MAX_FAMILY && (
        <AddMember
          first={!members.length}
          onAdded={(m) => {
            setMembers((all) => [...(all ?? []), m])
            setFresh(m.id)
          }}
        />
      )}
      {family && members && members.length >= MAX_FAMILY && (
        <p className="text-[15px] text-muted">You've added {MAX_FAMILY} people, the most the Family plan includes. Remove someone to add someone new.</p>
      )}
    </div>
  )
}

function Privacy() {
  return (
    <div className="rounded-[24px] bg-white p-5 sm:p-6">
      <p className="text-[16px] font-semibold text-ink">What family members get</p>
      <ul className="mt-2 space-y-1.5 text-[15px] leading-[1.5] text-muted">
        <li>• {ALERT_LABELS.appointments.long}.</li>
        <li>• {ALERT_LABELS.refills.long}.</li>
        <li>• Texts never name a doctor, a medicine or why you're going. Family members can't see your account.</li>
        <li>• Each person agrees to texts on their own phone, and can stop any time by replying STOP.</li>
      </ul>
    </div>
  )
}

function Upgrade({ paid, hasMembers }: { paid: boolean; hasMembers: boolean }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  return (
    <div className="rounded-[24px] bg-tint-purple p-5 sm:p-6">
      <p className="text-[17px] font-semibold text-ink">Family alerts are part of the Family plan.</p>
      <p className="mt-1 text-[15px] leading-[1.5] text-ink/80">
        {hasMembers
          ? "Your family members are saved, but Clara won't text them until you're on the Family plan again."
          : 'Switch to Family ($29.99/mo) to add up to 5 people.'}
      </p>
      {paid ? (
        <button
          onClick={() => {
            setBusy(true)
            openBilling().catch((e) => {
              setBusy(false)
              setNote(e instanceof BillingNotReady ? 'Billing opens soon.' : (e as Error).message)
            })
          }}
          disabled={busy}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-action px-5 py-2.5 text-[15px] text-white hover:bg-[#0077ed] disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Switch to Family
        </button>
      ) : (
        <a href="#pricing" className="mt-4 inline-flex rounded-full bg-action px-5 py-2.5 text-[15px] text-white hover:bg-[#0077ed]">
          See plans
        </a>
      )}
      {note && <p className="mt-2 text-[14px] text-muted">{note}</p>}
    </div>
  )
}

function AlertPicker({ value, onChange, disabled }: { value: FamilyAlert[]; onChange: (a: FamilyAlert[]) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {ALERTS.map((a) => {
        const on = value.includes(a)
        return (
          <button
            key={a}
            type="button"
            disabled={disabled || (on && value.length === 1)}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== a) : [...value, a])}
            className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] ring-1 disabled:cursor-default ${
              on ? 'bg-tint-blue text-action ring-action' : 'bg-white text-ink ring-control'
            }`}
          >
            {on && <Check className="h-4 w-4" />} {a === 'appointments' ? 'Appointments' : 'Refills'}
          </button>
        )
      })}
    </div>
  )
}

function AddMember({ first, onAdded }: { first: boolean; onAdded: (m: FamilyMember) => void }) {
  const [open, setOpen] = useState(first)
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [alerts, setAlertsState] = useState<FamilyAlert[]>(ALERTS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3.5 text-[17px] text-action ring-1 ring-action hover:bg-tint-blue">
        <Plus className="h-5 w-5" /> Add a family member
      </button>
    )
  }

  const field = 'h-12 w-full rounded-full bg-mist px-5 text-[17px] text-ink outline-none focus:ring-2 focus:ring-action'
  return (
    <form
      className="rounded-[24px] bg-white p-5 sm:p-6"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return
        setBusy(true)
        setError('')
        try {
          onAdded(await addFamily({ name, relationship, alerts }))
          setName('')
          setRelationship('')
          setAlertsState(ALERTS)
          setOpen(false)
        } catch (err) {
          setError((err as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <p className="text-[19px] font-semibold text-ink">Add a family member</p>
      <p className="mt-1 text-[15px] text-muted">You'll get a link to send them. They add their own number and say yes to texts.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="fam-name" className="mb-1.5 block text-[14px] font-medium text-ink">Their name</label>
          <input id="fam-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Sam" className={field} required />
        </div>
        <div>
          <label htmlFor="fam-rel" className="mb-1.5 block text-[14px] font-medium text-ink">Who they are to you (optional)</label>
          <input id="fam-rel" value={relationship} onChange={(e) => setRelationship(e.target.value)} maxLength={40} placeholder="Daughter, son, sister…" className={field} />
        </div>
      </div>
      <p className="mb-1.5 mt-4 text-[14px] font-medium text-ink">Text them about</p>
      <AlertPicker value={alerts} onChange={setAlertsState} />
      {error && <p className="mt-3 text-[14px] text-[#c4314b]">{error}</p>}
      <div className="mt-5 flex items-center gap-2">
        <button type="submit" disabled={busy || !name.trim()} className="inline-flex items-center gap-2 rounded-full bg-action px-6 py-3 text-[16px] text-white hover:bg-[#0077ed] disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Add and get their link
        </button>
        {!first && (
          <button type="button" onClick={() => setOpen(false)} className="rounded-full px-4 py-3 text-[16px] text-link hover:underline">
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

function Member({ m, open, onChange, onRemove }: { m: FamilyMember; open: boolean; onChange: (m: FamilyMember) => void; onRemove: () => void }) {
  const state = memberState(m)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  const status = {
    joined: { dot: 'bg-good', text: `Getting texts at ${m.phone ? prettyPhone(m.phone).replace(/^\(\d{3}\) \d{3}/, '(•••) •••') : 'their phone'}` },
    stopped: { dot: 'bg-steel', text: 'Stopped texts (they replied STOP). Send the link again if they want them back.' },
    invited: { dot: 'bg-launch', text: "Hasn't joined yet. Send them their link." },
  }[state]

  return (
    <article className="rounded-[24px] bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[19px] font-semibold text-ink">
            {m.name}
            {m.relationship && <span className="font-normal text-muted"> · {m.relationship}</span>}
          </p>
          <p className="mt-1 flex items-start gap-2 text-[15px] text-muted">
            <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${status.dot}`} />
            {status.text}
          </p>
        </div>
        {confirm ? (
          <span className="flex shrink-0 items-center gap-2">
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await removeFamily(m.id)
                  onRemove()
                } catch (e) {
                  setError((e as Error).message)
                  setBusy(false)
                }
              }}
              className="rounded-full bg-[#c4314b] px-4 py-2 text-[14px] text-white disabled:opacity-50"
            >
              Remove
            </button>
            <button onClick={() => setConfirm(false)} className="text-[14px] text-link hover:underline">
              Keep
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirm(true)} aria-label={`Remove ${m.name}`} className="shrink-0 rounded-full p-2 text-steel hover:bg-mist hover:text-ink">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      {confirm && <p className="mt-2 text-[14px] text-muted">Clara will stop texting {m.name} right away.</p>}

      <div className="mt-4">
        <AlertPicker
          value={m.alerts}
          onChange={async (alerts) => {
            const before = m
            onChange({ ...m, alerts })
            setError('')
            try {
              await setAlerts(m.id, alerts)
            } catch (e) {
              onChange(before)
              setError((e as Error).message)
            }
          }}
        />
      </div>

      {state !== 'joined' && <InviteActions m={m} highlight={open} />}
      {error && <p className="mt-3 text-[14px] text-[#c4314b]">{error}</p>}
    </article>
  )
}

function InviteActions({ m, highlight }: { m: FamilyMember; highlight: boolean }) {
  const [copied, setCopied] = useState(false)
  const link = inviteLink(m.invite_token)
  const first = m.name.trim().split(/\s+/)[0]
  const message = `Hi ${first}, I'm using Clara to keep track of my appointments and medicines. If you'd like a text before my appointments and when a refill is due, tap this link: ${link}`
  const btn = 'flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[14px] text-ink ring-1 ring-control hover:ring-action'

  return (
    <div className={`mt-4 rounded-[18px] p-4 ${highlight ? 'bg-tint-blue' : 'bg-mist'}`}>
      <p className="text-[15px] font-medium text-ink">{highlight ? `Now send ${first} their link.` : `${first}'s link`}</p>
      <p className="mt-1 break-all text-[13px] text-muted">{link}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`sms:?&body=${encodeURIComponent(message)}`} className="flex items-center gap-1.5 rounded-full bg-action px-4 py-2 text-[14px] text-white hover:bg-[#0077ed]">
          <MessageSquare className="h-4 w-4" /> Text it to {first}
        </a>
        <button
          onClick={() => {
            navigator.clipboard?.writeText(message).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            })
          }}
          className={btn}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy message'}
        </button>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <button onClick={() => navigator.share({ text: message }).catch(() => {})} className={btn}>
            <Share2 className="h-4 w-4" /> Share
          </button>
        )}
      </div>
      <p className="mt-2 text-[13px] text-muted">Only send this link to {first}. Anyone who opens it can sign up for these texts.</p>
    </div>
  )
}
