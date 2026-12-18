import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Loader2, Mail, X } from 'lucide-react'
import BuddyAvatar from './BuddyAvatar'
import { AgreementCheckbox } from './Agreement'
import { rememberAgreement } from '../lib/terms'
import { sendCode, verifyCode } from '../lib/auth'
import { accountsEnabled, supabase } from '../lib/supabase'

/**
 * Sign in or create an account with an emailed code. No password to remember.
 * Used inline (end of setup) and as a dialog (nav "Log in").
 */
export function SignInPanel({ onDone, intro }: { onDone?: () => void; intro?: string }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [agreed, setAgreed] = useState(false)
  const codeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (stage === 'code') codeRef.current?.focus()
  }, [stage])

  // Signed in through the emailed link (in this tab or another): close up and carry on
  useEffect(() => {
    if (stage !== 'code' || !supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_IN' && s) onDone?.()
    })
    return () => data.subscription.unsubscribe()
  }, [stage, onDone])

  if (!accountsEnabled) {
    return (
      <div className="text-left">
        <p className="text-[17px] font-semibold text-ink">Accounts open soon.</p>
        <p className="mt-1 text-[15px] leading-[1.5] text-muted">
          Until then, your setup is saved on this device, so nothing you've entered is lost.
        </p>
      </div>
    )
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const field =
    'h-14 w-full rounded-full bg-white px-5 text-[19px] text-ink outline-none ring-1 ring-control focus:ring-2 focus:ring-action'
  const button =
    'flex h-14 w-full items-center justify-center gap-2 rounded-full bg-action text-[17px] text-white transition-colors hover:bg-[#0077ed] disabled:opacity-50'

  return stage === 'email' ? (
    <form
      className="text-left"
      onSubmit={(e) => {
        e.preventDefault()
        if (!agreed) return
        run(async () => {
          rememberAgreement(email)
          await sendCode(email)
          setStage('code')
        })
      }}
    >
      {intro && <p className="mb-4 text-[15px] leading-[1.5] text-muted">{intro}</p>}
      <label className="block">
        <span className="mb-2 block text-[15px] font-semibold text-ink">Your email</span>
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className={field}
        />
      </label>
      <div className="mt-4">
        <AgreementCheckbox checked={agreed} onChange={setAgreed} />
      </div>
      {error && <p className="mt-3 text-[15px] text-[#c4314b]" role="alert">{error}</p>}
      <button type="submit" disabled={busy || !email || !agreed} className={`${button} mt-4`}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mail className="h-5 w-5" />}
        Email me a sign-in link
      </button>
      <p className="mt-3 text-center text-[13px] text-steel">New here? This creates your account. No password needed. You'll need to tick the box above to continue.</p>
    </form>
  ) : (
    <form
      className="text-left"
      onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          await verifyCode(email, code)
          onDone?.()
        })
      }}
    >
      <p className="text-[17px] leading-[1.5] text-ink">
        We emailed <span className="font-semibold">{email}</span>. It can take a minute to arrive.
      </p>
      <p className="mt-2 text-[15px] leading-[1.5] text-muted">
        Tap the sign-in link in that email, or type the code below if the email shows one.
      </p>
      <label className="mt-4 block">
        <span className="mb-2 block text-[15px] font-semibold text-ink">Code from the email</span>
        <input
          ref={codeRef}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={10}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          placeholder="123456"
          className={`${field} tracking-[0.3em]`}
        />
      </label>
      {error && <p className="mt-3 text-[15px] text-[#c4314b]" role="alert">{error}</p>}
      <button type="submit" disabled={busy || code.length < 6} className={`${button} mt-4`}>
        {busy && <Loader2 className="h-5 w-5 animate-spin" />}
        Sign in
      </button>
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-[15px]">
        <button type="button" onClick={() => { setStage('email'); setCode(''); setError('') }} className="flex items-center gap-1 text-link hover:underline">
          <ArrowLeft className="h-4 w-4" /> Different email
        </button>
        <button type="button" disabled={busy} onClick={() => run(() => sendCode(email))} className="text-link hover:underline">
          Send a new code
        </button>
      </div>
    </form>
  )
}

export default function SignInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-4 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signin-title"
        className="relative w-full max-w-[440px] rounded-[28px] bg-mist p-6 shadow-[0_20px_60px_rgba(0,0,0,0.15)] sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-steel hover:bg-white hover:text-ink">
          <X className="h-5 w-5" />
        </button>
        <BuddyAvatar size={56} />
        <h2 id="signin-title" className="mt-4 font-display text-[28px] font-semibold leading-tight text-ink">
          Welcome back.
        </h2>
        <p className="mb-6 mt-1 text-[17px] text-muted">Sign in or create your account.</p>
        <SignInPanel onDone={onClose} />
      </div>
    </div>
  )
}
