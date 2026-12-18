import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import BuddyAvatar from './BuddyAvatar'
import { AgreementCheckbox } from './Agreement'
import { signOut, useSession } from '../lib/auth'
import { hasAgreed, pendingAgreementFor, recordAgreement } from '../lib/terms'

/**
 * Nobody uses an account until they've agreed to the current Terms of Use and Medical Disclaimer.
 * If they ticked the box while signing up on this device, it's saved automatically. Otherwise (signed in on
 * another device, or the Terms changed) this asks them, and the account stays closed until they agree or sign out.
 */
export default function TermsGate({ paused }: { paused?: boolean }) {
  const { user } = useSession()
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [autoFailed, setAutoFailed] = useState(false)
  const needs = !!user && !hasAgreed(user)
  const pending = user && needs ? pendingAgreementFor(user) : null

  useEffect(() => {
    if (!pending) return
    // If it can't be saved, ask them directly instead of letting them in without a record
    recordAgreement(pending).catch(() => setAutoFailed(true))
  }, [pending])

  if (!needs || paused || (pending && !autoFailed)) return null

  const agree = async () => {
    setBusy(true)
    setError('')
    try {
      await recordAgreement()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="terms-title"
        className="max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-[28px] bg-mist p-6 shadow-[0_20px_60px_rgba(0,0,0,0.15)] sm:p-8"
      >
        <BuddyAvatar size={56} />
        <h2 id="terms-title" className="mt-4 font-display text-[26px] font-semibold leading-tight text-ink">
          One thing before you continue.
        </h2>
        <ul className="mt-4 space-y-2 text-[15px] leading-[1.5] text-ink">
          <li>• Clara is an AI assistant, not a doctor, nurse or pharmacist.</li>
          <li>• Nothing Clara says is medical advice, and AI can be wrong.</li>
          <li>• Your health decisions stay between you, your doctor and your pharmacist.</li>
          <li>• In an emergency, call 911.</li>
        </ul>
        <div className="mt-5">
          <AgreementCheckbox checked={checked} onChange={setChecked} />
        </div>
        {error && (
          <p className="mt-3 text-[15px] text-[#c4314b]" role="alert">
            {error}
          </p>
        )}
        <button
          onClick={agree}
          disabled={!checked || busy}
          className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-action text-[17px] text-white transition-colors hover:bg-[#0077ed] disabled:opacity-50"
        >
          {busy && <Loader2 className="h-5 w-5 animate-spin" />}I agree
        </button>
        <button onClick={() => signOut()} className="mt-3 w-full text-center text-[15px] text-link hover:underline">
          Sign out instead
        </button>
      </div>
    </div>
  )
}
