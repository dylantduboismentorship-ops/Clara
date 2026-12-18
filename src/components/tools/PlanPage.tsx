import { useCallback, useState } from 'react'
import { ArrowRight, CheckCircle2, CreditCard, Ear, FlaskConical, Loader2, Settings } from 'lucide-react'
import { AccountGate, ToolShell, longDate } from './ToolShell'
import { BillingNotReady, PLAN_LABEL, getMyPlan, openBilling, type MyPlan } from '../../lib/billing'
import { useAllowance, useWatch } from '../../lib/health'

const justPaid = () => /[?&]checkout=done/.test(location.hash)

export default function PlanPage() {
  return (
    <ToolShell icon={<CreditCard className="h-5 w-5 text-action" />} title="Your plan" intro="See your plan, change it, update your card or cancel. Payments are handled securely by Stripe.">
      <AccountGate why="Sign in to see your plan.">
        <Plan />
      </AccountGate>
    </ToolShell>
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
