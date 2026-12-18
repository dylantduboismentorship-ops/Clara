import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { H2, Kicker, Lead, Reveal, Section } from './ui'
import SignInDialog from './SignIn'
import { useSession } from '../lib/auth'
import { accountsEnabled } from '../lib/supabase'
import { BillingNotReady, checkout, openBilling, useMyPlan, type PlanName, type PaidPlan } from '../lib/billing'

const PLANS: { id: PlanName; name: string; price: string; period: string; pitch: string; features: string[]; cta: string; featured?: boolean }[] = [
  {
    id: 'free',
    name: 'Free',
    price: '$0',
    period: '',
    pitch: 'The tools, free for everyone.',
    features: [
      'Medical dictionary, 90,000+ terms',
      'Medication interaction check',
      'Ask Clara general health questions',
      'Your first lab report explained, free',
      'Your first Visit Mode recap, free',
    ],
    cta: 'Start free',
  },
  {
    id: 'individual',
    name: 'Individual',
    price: '$14.99',
    period: '/mo',
    pitch: 'Clara handles it.',
    features: [
      'Visit Mode: a recap, plan of care and debrief for every appointment',
      'Every lab report explained in plain English',
      'Appointments booked and added to your calendar',
      'Text reminders before every visit',
      'Refill tracking with your pharmacy',
      'Your medication list saved and rechecked',
      'Text or call Clara any time',
    ],
    cta: 'Get started',
    featured: true,
  },
  {
    id: 'family',
    name: 'Family',
    price: '$29.99',
    period: '/mo',
    pitch: 'Everyone you take care of.',
    features: [
      'Everything in Individual',
      'Up to 5 family members',
      'Care dashboard for parents',
      'Shared access for brothers and sisters',
      'Priority help from a real person',
    ],
    cta: 'Get Family',
  },
]

const ADD_ONS = [{ label: 'For employers', price: '$3–$7 per employee / month' }]

export default function Pricing() {
  const { user } = useSession()
  const mine = useMyPlan(user?.id)
  const [signIn, setSignIn] = useState(false)
  const [pending, setPending] = useState<PaidPlan | null>(null)
  const [busy, setBusy] = useState<PlanName | null>(null)
  const [note, setNote] = useState('')
  const paying = !!mine && mine.plan !== 'free'

  async function go(plan: PaidPlan) {
    setBusy(plan)
    setNote('')
    try {
      // leaving for Stripe's page: the busy state stays until the browser moves on
      await (paying ? openBilling() : checkout(plan))
    } catch (e) {
      setBusy(null)
      if (e instanceof BillingNotReady) {
        setNote("Plans open soon. Join the waitlist below and we'll let you know.")
        document.querySelector('#waitlist')?.scrollIntoView({ behavior: 'smooth' })
      } else setNote((e as Error).message)
    }
  }

  function choose(plan: PlanName) {
    if (plan === 'free') return
    if (!accountsEnabled) {
      location.hash = '#waitlist'
      return
    }
    if (!user) {
      setPending(plan)
      setSignIn(true)
      return
    }
    go(plan)
  }

  // Signed in from the plan button: carry on to checkout
  useEffect(() => {
    if (user && pending) {
      setSignIn(false)
      setPending(null)
      go(pending)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pending])

  const label = (p: (typeof PLANS)[number]) => {
    if (busy === p.id) return paying ? 'Opening billing…' : 'Opening checkout…'
    if (p.id === 'free') return mine ? (paying ? 'Included' : 'Your plan') : p.cta
    if (mine?.plan === p.id) return 'Manage my plan'
    if (paying) return `Switch to ${p.name}`
    return p.cta
  }

  return (
    <Section id="pricing" tone="mist">
      <Reveal className="text-center">
        <Kicker>Pricing</Kicker>
        <H2>Simple plans. Cancel anytime.</H2>
        <Lead className="mx-auto max-w-lg">The dictionary and medication check are free, and so are your first lab report and your first visit recap. Everything else starts at $14.99.</Lead>
      </Reveal>

      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        {PLANS.map((p, i) => (
          <Reveal key={p.name} delay={i * 80}>
            <div
              className={`flex h-full flex-col rounded-[28px] bg-white p-8 ${
                p.featured ? 'shadow-[0_0_0_2px_#0071e3]' : ''
              }`}
            >
              {p.featured && <p className="mb-2 text-[12px] font-semibold text-launch">Most popular</p>}
              <p className="font-display text-[24px] font-semibold text-ink">{p.name}</p>
              <p className="mt-1 text-[17px] text-muted">{p.pitch}</p>
              <p className="mt-6 flex items-baseline gap-1">
                <span className="font-display text-[48px] font-semibold leading-none tracking-[-0.01em] text-ink">
                  {p.price}
                </span>
                <span className="text-[17px] text-muted">{p.period}</span>
              </p>
              <ul className="mt-7 flex-1 space-y-3">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-[15px] text-ink">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-action" strokeWidth={2.5} />
                    {f}
                  </li>
                ))}
              </ul>
              {p.id === 'free' ? (
                mine ? (
                  <p className="mt-8 py-3 text-center text-[17px] text-muted">{label(p)}</p>
                ) : (
                  <a href="#waitlist" className="mt-8 rounded-full py-3 text-center text-[17px] text-action ring-1 ring-action transition-colors hover:bg-tint-blue">
                    {p.cta}
                  </a>
                )
              ) : (
                <button
                  onClick={() => choose(p.id)}
                  disabled={!!busy}
                  aria-current={mine?.plan === p.id ? 'true' : undefined}
                  className={`mt-8 flex items-center justify-center gap-2 rounded-full py-3 text-center text-[17px] transition-colors disabled:opacity-60 ${
                    p.featured
                      ? 'bg-action text-white hover:bg-[#0077ed]'
                      : 'text-action ring-1 ring-action hover:bg-tint-blue'
                  }`}
                >
                  {busy === p.id && <Loader2 className="h-4 w-4 animate-spin" />}
                  {label(p)}
                </button>
              )}
            </div>
          </Reveal>
        ))}
      </div>

      {note && (
        <p className="mt-5 text-center text-[15px] text-ink" role="status">
          {note}
        </p>
      )}
      <p className="mt-5 text-center text-[13px] text-steel">
        Secure payment by Stripe. Cancel anytime from your plan page. By subscribing, you agree to the{' '}
        <a href="#/terms" className="text-link hover:underline">Terms of Use and Medical Disclaimer</a>. Clara is not a doctor and does not
        give medical advice.
      </p>
      <SignInDialog
        open={signIn}
        onClose={() => {
          setSignIn(false)
          setPending(null)
        }}
      />

      <Reveal>
        <div className="mt-5 grid gap-5">
          {ADD_ONS.map((a) => (
            <div key={a.label} className="rounded-[28px] bg-white px-7 py-6">
              <p className="text-[15px] font-semibold text-ink">{a.label}</p>
              <p className="mt-1 text-[15px] text-muted">{a.price}</p>
            </div>
          ))}
        </div>
      </Reveal>
    </Section>
  )
}
