import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, CreditCard, Ear, FlaskConical, Loader2, Settings, Trash2, Users } from 'lucide-react'
import { AccountGate, ToolShell, longDate } from './ToolShell'
import { BillingNotReady, PLAN_LABEL, getMyPlan, openBilling, type MyPlan } from '../../lib/billing'
import { useAllowance, useWatch } from '../../lib/health'
import { deleteMyAccount, forgetDeleted, justDeleted } from '../../lib/account'

const justPaid = () => /[?&]checkout=done/.test(location.hash)

export default function PlanPage() {
  const [deleted] = useState(justDeleted)
  useEffect(() => {
    if (deleted) forgetDeleted()
  }, [deleted])
  if (deleted) {
    return (
      <ToolShell icon={<CheckCircle2 className="h-5 w-5 text-good" />} title="Your account has been deleted" intro="Your account and everything in it are gone for good." notice={false}>
        <section className="mt-8 rounded-[28px] bg-white p-6 sm:p-8" role="status">
          <p className="text-[17px] leading-[1.6] text-ink">
            We deleted your account, your health information, your files and recordings, and any plan you had. You won't be
            charged again. You've also been signed out of this device.
          </p>
          <p className="mt-3 text-[15px] leading-[1.6] text-muted">
            As our <a href="#/privacy" className="text-link hover:underline">Privacy Policy</a> explains, we keep only the record
            that you agreed to our Terms, and Stripe keeps payment records that tax law requires.
          </p>
          <a href="#top" className="mt-6 inline-flex rounded-full bg-action px-6 py-3 text-[17px] text-white hover:bg-[#0077ed]">
            Back to home
          </a>
        </section>
      </ToolShell>
    )
  }
  return (
    <ToolShell icon={<CreditCard className="h-5 w-5 text-action" />} title="Your plan" intro="See your plan, change it, update your card or cancel. Payments are handled securely by Stripe.">
      <AccountGate why="Sign in to see your plan.">
        <Plan />
        <DeleteAccount />
      </AccountGate>
    </ToolShell>
  )
}

/** "Delete my account": closed by default, explains exactly what goes, and needs DELETE typed to confirm. */
function DeleteAccount() {
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = word.trim().toUpperCase() === 'DELETE'

  return (
    <section className="mt-10 rounded-[28px] bg-white p-6 sm:p-8">
      <h3 className="text-[19px] font-semibold text-ink">Delete your account</h3>
      <p className="mt-1 text-[15px] leading-[1.55] text-muted">
        Permanently erase your account and everything you've stored with Clara. See our{' '}
        <a href="#/privacy" className="text-link hover:underline">Privacy Policy</a>.
      </p>
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[16px] text-[#c4314b] ring-1 ring-[#c4314b]/60 hover:bg-[#c4314b]/5"
        >
          <Trash2 className="h-4 w-4" /> Delete my account
        </button>
      ) : (
        <form
          className="mt-5 rounded-[20px] bg-[#c4314b]/[0.06] p-5"
          onSubmit={(e) => {
            e.preventDefault()
            if (!ready || busy) return
            setBusy(true)
            setError('')
            deleteMyAccount(word)
              .then(() => location.reload())
              .catch((err) => {
                setBusy(false)
                setError((err as Error).message)
              })
          }}
        >
          <p className="text-[16px] font-semibold text-ink">This can't be undone. Deleting your account will:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-[1.55] text-ink">
            <li>erase your profile, doctors, pharmacy, appointments, reminders and medicines</li>
            <li>erase your lab reports, visit recaps, transcripts and chats with Clara, and every uploaded file</li>
            <li>end any plan right away, including time left in the month you paid for, and stop all future charges</li>
            <li>sign you out of this device</li>
          </ul>
          <label className="mt-4 block text-[15px] text-ink" htmlFor="delete-confirm">
            Type <span className="font-semibold">DELETE</span> to confirm
          </label>
          <input
            id="delete-confirm"
            value={word}
            onChange={(e) => setWord(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="mt-2 w-full max-w-[260px] rounded-[12px] bg-white px-4 py-2.5 text-[16px] text-ink ring-1 ring-control focus:outline-none focus:ring-2 focus:ring-[#c4314b]"
          />
          {error && (
            <p className="mt-3 text-[14px] text-[#c4314b]" role="alert">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={!ready || busy}
              className="inline-flex items-center gap-2 rounded-full bg-[#c4314b] px-5 py-2.5 text-[16px] text-white hover:bg-[#a82a40] disabled:opacity-40"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Permanently delete my account
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setWord('')
                setError('')
              }}
              className="rounded-full px-5 py-2.5 text-[16px] text-ink ring-1 ring-control hover:bg-mist"
            >
              Keep my account
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

function Plan() {
  const [waiting] = useState(justPaid)
  // Right after checkout, Stripe confirms the payment to the server within a few seconds: wait for it.
  const load = useCallback(() => getMyPlan(), [])
  const { value: plan, timedOut } = useWatch(load, (p: MyPlan) => !waiting || p.plan !== 'free', 2000, 60_000)
  const allowance = useAllowance(plan?.plan)

  if (!plan) {
    return (
      <div className="mt-8 flex items-center gap-2 text-[16px] text-muted">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading your plan…
      </div>
    )
  }

  if (waiting && plan.plan === 'free') {
    return (
      <section className="mt-8 rounded-[28px] bg-white p-6 sm:p-8" aria-live="polite">
        <p className="flex items-center gap-2 text-[19px] font-semibold text-ink">
          {!timedOut && <Loader2 className="h-5 w-5 animate-spin text-action" />}
          {timedOut ? 'Your payment is still being confirmed.' : 'Confirming your payment…'}
        </p>
        <p className="mt-2 text-[16px] text-muted">
          {timedOut
            ? "Stripe sometimes takes a few minutes. Refresh this page in a bit; you won't be charged twice."
            : 'This usually takes a few seconds.'}
        </p>
      </section>
    )
  }

  const paid = plan.plan !== 'free'
  return (
    <>
      <section className="mt-8 rounded-[28px] bg-white p-6 sm:p-8">
        {waiting && paid && (
          <p className="mb-4 flex items-center gap-2 text-[16px] font-semibold text-good">
            <CheckCircle2 className="h-5 w-5" /> Payment confirmed. Welcome aboard.
          </p>
        )}
        <p className="text-[14px] text-muted">Current plan</p>
        <h2 className="mt-1 font-display text-[32px] font-semibold text-ink">{PLAN_LABEL[plan.plan]}</h2>
        <StatusLine plan={plan} />
        {!paid && allowance && (
          <ul className="mt-4 space-y-1 text-[15px] text-ink">
            <li>Free lab reports left: {allowance.labsLeft}</li>
            <li>Free visit recaps left: {allowance.visitsLeft}</li>
          </ul>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {paid || plan.hasBilling ? <BillingButton paid={paid} /> : null}
          {!paid && (
            <a href="#pricing" className="rounded-full bg-action px-6 py-3 text-[17px] text-white hover:bg-[#0077ed]">
              See plans
            </a>
          )}
        </div>
      </section>

      {paid && (
        <section className="mt-6">
          <h3 className="text-[21px] font-semibold text-ink">What to do next</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Next href="#/visit" icon={<Ear className="h-5 w-5 text-action" />} title="Visit Mode" text="Turn it on at your next appointment." />
            <Next href="#/labs" icon={<FlaskConical className="h-5 w-5 text-purple" />} title="Lab results" text="Upload your latest blood work." />
            <Next href="#/setup" icon={<Settings className="h-5 w-5 text-good" />} title="Your setup" text="Doctors, pharmacy and reminders." />
          </div>
          {plan.plan === 'family' && (
            <div className="mt-3">
              <Next href="#/family" icon={<Users className="h-5 w-5 text-purple" />} title="Family alerts" text="Add up to 5 people for appointment and refill texts." />
            </div>
          )}
        </section>
      )}
    </>
  )
}

function StatusLine({ plan }: { plan: MyPlan }) {
  if (plan.plan === 'free') return <p className="mt-2 text-[16px] text-muted">The dictionary, medication check, and one free lab report and visit recap.</p>
  if (plan.status === 'past_due') {
    return <p className="mt-2 text-[16px] font-semibold text-launch">Your last payment didn't go through. Update your card to keep your plan.</p>
  }
  if (plan.cancels && plan.renewsAt) return <p className="mt-2 text-[16px] text-muted">Cancelled. You keep everything until {longDate(plan.renewsAt)}.</p>
  if (plan.renewsAt) return <p className="mt-2 text-[16px] text-muted">Renews on {longDate(plan.renewsAt)}.</p>
  return null
}

function BillingButton({ paid }: { paid: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div>
      <button
        onClick={() => {
          setBusy(true)
          setError('')
          openBilling().catch((e) => {
            setBusy(false)
            setError(e instanceof BillingNotReady ? 'Billing opens soon.' : (e as Error).message)
          })
        }}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-[17px] text-action ring-1 ring-action hover:bg-tint-blue disabled:opacity-50"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {paid ? 'Manage plan and billing' : 'Billing history'}
      </button>
      {error && <p className="mt-2 text-[14px] text-[#c4314b]" role="alert">{error}</p>}
    </div>
  )
}

function Next({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <a href={href} className="group flex flex-col rounded-[20px] bg-white p-5 hover:ring-1 hover:ring-action">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mist">{icon}</span>
      <span className="mt-3 text-[16px] font-semibold text-ink">{title}</span>
      <span className="mt-1 flex-1 text-[14px] text-muted">{text}</span>
      <ArrowRight className="mt-3 h-4 w-4 text-action transition-transform group-hover:translate-x-1" />
    </a>
  )
}
