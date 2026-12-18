import type { ReactNode } from 'react'
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react'
import { SignInPanel } from '../SignIn'
import { DisclaimerCard } from '../Disclaimer'
import { useSession } from '../../lib/auth'
import { accountsEnabled } from '../../lib/supabase'
import { canSpeak, speak, useSpeaking, useVoiceFailed, useVoiceReady } from '../../lib/speak'

/** The frame every tool page shares: back link, icon, headline, one-line intro. */
export function ToolShell({
  icon,
  iconClass,
  title,
  intro,
  notice = true,
  children,
}: {
  icon: ReactNode
  iconClass?: string
  title: string
  intro: ReactNode
  /** The "not medical advice" notice under the intro. On by default. */
  notice?: boolean
  children: ReactNode
}) {
  return (
    <main className="min-h-screen bg-mist px-5 pb-24 pt-10 sm:px-8 sm:pt-14 print:bg-white print:p-0">
      <div className="mx-auto max-w-[760px]">
        <a href="#top" className="inline-flex items-center gap-1 text-[15px] text-link hover:underline print:hidden">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </a>
        <section className="mt-10 print:mt-0">
          <span className={`flex h-12 w-12 items-center justify-center rounded-full bg-white print:hidden ${iconClass ?? ''}`}>{icon}</span>
          <h1 className="mt-5 font-display text-[34px] font-semibold leading-[1.1] text-ink sm:text-[44px]">{title}</h1>
          <p className="mt-3 max-w-[620px] text-[17px] leading-[1.5] text-muted sm:text-[19px] print:hidden">{intro}</p>
          {notice && <DisclaimerCard className="mt-6" />}
        </section>
        {children}
      </div>
    </main>
  )
}

/**
 * These tools keep health records, so they need an account. Shows sign-in (or "accounts open
 * soon") until then, with a way to see an example first.
 */
export function AccountGate({ why, onExample, children }: { why: string; onExample?: () => void; children: ReactNode }) {
  const { user, ready } = useSession()
  if (!ready) return null
  if (user) return <>{children}</>
  return (
    <div className="mt-8 space-y-4">
      <div className="rounded-[24px] bg-white p-6 sm:p-7">
        {accountsEnabled ? (
          <SignInPanel intro={why} />
        ) : (
          <>
            <p className="text-[17px] font-semibold text-ink">Opening soon.</p>
            <p className="mt-1 text-[15px] text-muted">
              {onExample
                ? 'This keeps health records, so it needs an account, and accounts open soon. Until then, take a look at an example.'
                : 'Accounts open soon.'}
            </p>
          </>
        )}
      </div>
      {onExample && (
        <button onClick={onExample} className="w-full rounded-full bg-white py-3.5 text-[17px] text-action ring-1 ring-action hover:bg-tint-blue">
          See an example first
        </button>
      )}
    </div>
  )
}

export function ExampleBanner({ onClose }: { onClose: () => void }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-tint-orange px-5 py-3 print:hidden">
      <p className="text-[15px] text-ink">
        <span className="font-semibold">Example.</span> Made-up results to show what Clara does.
      </p>
      <button onClick={onClose} className="text-[15px] font-semibold text-link hover:underline">
        Close example
      </button>
    </div>
  )
}

export function ReadAloud({ id, text, label = 'Read it to me' }: { id: string; text: string; label?: string }) {
  const speaking = useSpeaking()
  const ready = useVoiceReady()
  const failed = useVoiceFailed()
  if (!canSpeak || !ready) return null // only Clara's own voice, never a robotic stand-in
  const on = speaking === id
  return (
    <span className="inline-flex flex-wrap items-center gap-2 print:hidden">
      <button
        onClick={() => speak(id, text)}
        className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] text-action ring-1 ring-action hover:bg-tint-blue"
        aria-pressed={on}
      >
        {on ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />} {on ? 'Stop reading' : label}
      </button>
      {failed === id && (
        <span className="text-[13px] text-muted" role="status">
          Couldn't reach Clara's voice. Try again in a moment.
        </span>
      )}
    </span>
  )
}

export function Fine({ children }: { children: ReactNode }) {
  return <footer className="mt-16 border-t border-control pt-6 text-[13px] leading-[1.6] text-steel">{children}</footer>
}

export const longDate = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''

const UPGRADE: Record<'lab' | 'visit', { title: string; body: string }> = {
  lab: {
    title: "You've used your free lab report.",
    body: 'Individual ($14.99/mo) explains every lab report you upload, plus Visit Mode, reminders and refill tracking.',
  },
  visit: {
    title: "You've used your free Visit Mode recap.",
    body: 'Individual ($14.99/mo) gives you a recap and a debrief with Clara for every appointment, plus lab results, reminders and refill tracking.',
  },
}

/** Shown in place of the uploader or recorder once a free account has used its free try. */
export function UpgradeCard({ kind }: { kind: 'lab' | 'visit' }) {
  const u = UPGRADE[kind]
  return (
    <section className="mt-8 rounded-[28px] bg-white p-6 sm:p-8">
      <h2 className="text-[21px] font-semibold text-ink">{u.title}</h2>
      <p className="mt-2 text-[16px] leading-[1.5] text-muted">{u.body}</p>
      <p className="mt-2 text-[16px] leading-[1.5] text-muted">Everything you've already saved stays in your account.</p>
      <a href="#pricing" className="mt-6 inline-flex rounded-full bg-action px-6 py-3 text-[17px] text-white hover:bg-[#0077ed]">
        See plans
      </a>
    </section>
  )
}

/** A failure message that's really "upgrade to keep going" gets a button to the plans. */
export const isLimit = (error: string | null) => !!error && /^You've used your free/.test(error)
