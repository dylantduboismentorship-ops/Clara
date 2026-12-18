import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, MessageSquare } from 'lucide-react'
import { ToolShell } from './ToolShell'
import { getInvite, joinFamily, type InviteInfo } from '../../lib/family'
import { ALERT_LABELS, familySmsConsent } from '../../content/family'
import { toE164 } from '../../lib/phone'

/** #/join/<token>: a family member agrees to texts about someone's care. No account needed. */
export default function JoinPage() {
  const token = location.hash.replace(/^#\/join\/?/, '').split(/[/?]/)[0]
  const [info, setInfo] = useState<InviteInfo | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    getInvite(token)
      .then((i) => {
        setInfo(i)
        setDone(i.joined)
      })
      .catch((e) => setError((e as Error).message))
  }, [token])

  const title = info ? `${info.owner} wants to keep you in the loop.` : 'Family alerts from Clara'
  return (
    <ToolShell icon={<MessageSquare className="h-5 w-5 text-purple" />} title={title} intro={info ? `Hi ${info.name}. ${info.owner} uses Clara to keep track of appointments and medicines, and asked Clara to text you too.` : 'Text alerts about the care of someone you love.'} notice={false}>
      {!info && !error && (
        <p className="mt-8 flex items-center gap-2 text-[17px] text-muted">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </p>
      )}
      {error && <div className="mt-8 rounded-[24px] bg-white p-6 text-[17px] text-ink">{error}</div>}
      {info && done && <Joined info={info} />}
      {info && !done && <JoinForm token={token} info={info} onJoined={() => setDone(true)} />}
    </ToolShell>
  )
}

function Joined({ info }: { info: InviteInfo }) {
  return (
    <div className="mt-8 rounded-[24px] bg-white p-6 sm:p-8">
      <p className="flex items-center gap-2 text-[19px] font-semibold text-good">
        <CheckCircle2 className="h-6 w-6" /> You're all set.
      </p>
      <p className="mt-2 text-[17px] leading-[1.5] text-ink">
        You'll get a welcome text shortly. After that, Clara will text you about {info.owner}'s {info.alerts.join(' and ')}. To stop, reply STOP to
        any text.
      </p>
    </div>
  )
}

function JoinForm({ token, info, onJoined }: { token: string; info: InviteInfo; onJoined: () => void }) {
  const [phone, setPhone] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = !!toE164(phone)

  return (
    <form
      className="mt-8 space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || !agree) return
        setBusy(true)
        setError('')
        try {
          await joinFamily(token, phone)
          onJoined()
        } catch (err) {
          setError((err as Error).message)
          setBusy(false)
        }
      }}
    >
      <div className="rounded-[24px] bg-white p-5 sm:p-6">
        <p className="text-[16px] font-semibold text-ink">What you'll get</p>
        <ul className="mt-2 space-y-1.5 text-[15px] leading-[1.5] text-muted">
          {info.alerts.map((a) => (
            <li key={a}>• {ALERT_LABELS[a].long}.</li>
          ))}
          <li>• Texts never name a doctor, a medicine or why {info.owner} is going. You won't see {info.owner}'s account.</li>
        </ul>
      </div>

      <div className="rounded-[24px] bg-white p-5 sm:p-6">
        <label htmlFor="join-phone" className="block text-[16px] font-semibold text-ink">
          Your mobile number
        </label>
        <input
          id="join-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="(813) 555-0123"
          className="mt-2 h-14 w-full rounded-full bg-mist px-5 text-[18px] text-ink outline-none focus:ring-2 focus:ring-action"
        />
        <label className="mt-4 flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#0071e3]" />
          <span className="text-[14px] leading-[1.55] text-ink">{familySmsConsent(info.owner, info.alerts)}</span>
        </label>
        <p className="mt-3 text-[13px] text-muted">
          See our{' '}
          <a href="#/privacy" target="_blank" className="text-link hover:underline">Privacy Policy</a> and{' '}
          <a href="#/terms" target="_blank" className="text-link hover:underline">Terms</a>.
        </p>
        {error && <p className="mt-3 text-[14px] text-[#c4314b]">{error}</p>}
        <button
          type="submit"
          disabled={!valid || !agree || busy}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-action py-3.5 text-[17px] text-white hover:bg-[#0077ed] disabled:opacity-50"
        >
          {busy && <Loader2 className="h-5 w-5 animate-spin" />} Send me texts
        </button>
      </div>
    </form>
  )
}
