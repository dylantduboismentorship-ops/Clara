import { useState, type FormEvent } from 'react'
import { CircleCheck } from 'lucide-react'
import BuddyAvatar from './BuddyAvatar'
import { BRAND, NAV_LINKS } from '../content/brand'
import { LEGAL } from '../content/legal'

export function FinalCTA() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    // TODO: wire to Netlify Forms or an email list (ConvertKit, Beehiiv, etc.)
    if (email) setSent(true)
  }

  return (
    <section id="waitlist" className="scroll-mt-12 bg-white px-5 py-20 text-center sm:px-8 md:py-[110px]">
      <div className="mx-auto flex max-w-2xl flex-col items-center">
        <BuddyAvatar size={112} />
        <h2 className="mt-8 font-display text-[34px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink sm:text-[48px]">
          Let Clara take it from here.
        </h2>
        <p className="mt-4 text-[19px] text-muted">
          Clara is opening to early members first. Join the list and we'll let you know the moment you're in.
        </p>

        {sent ? (
          <p className="mt-10 flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-[17px] text-ink">
            <CircleCheck className="h-5 w-5 text-good" /> You're on the list. Talk soon!
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-10 flex w-full max-w-md flex-col gap-3 sm:flex-row">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email"
              aria-label="Your email"
              className="min-w-0 flex-1 rounded-full bg-white px-6 py-3.5 text-[17px] text-ink ring-1 ring-steel placeholder:text-steel focus:outline-none focus:ring-2 focus:ring-action"
            />
            <button
              type="submit"
              className="rounded-full bg-action px-7 py-3.5 text-[17px] text-white transition-colors hover:bg-[#0077ed]"
            >
              Join the list
            </button>
          </form>
        )}
        <p className="mt-6 text-[13px] text-steel">Clara is an AI assistant, not a doctor, and does not give medical advice.</p>
      </div>
    </section>
  )
}

export default function Footer() {
  return (
    <footer className="bg-mist px-5 pb-10 pt-8 sm:px-8">
      <div className="mx-auto max-w-[1080px] pt-0 text-[12px] leading-[1.6] text-muted">
        <p>
          <span className="font-semibold text-ink">Medical disclaimer.</span> {BRAND.assistant} is an AI health assistant, not a
          doctor, nurse or pharmacist, and {BRAND.name} is not a health care provider. Nothing on this site, and nothing{' '}
          {BRAND.assistant} says, writes or reads aloud, is medical advice, a diagnosis or a treatment plan. It is general
          information only and can be wrong or incomplete. Medication information comes from FDA drug labels and may not include
          every interaction. Never start, stop or change a medicine, and never delay or ignore advice from your doctor, because of
          something you read here. Always talk to your doctor or pharmacist before making any health decision. You are
          responsible for the decisions you make. In an emergency, call 911. For a mental health crisis, call or text 988.{' '}
          <a href="#/terms" className="text-link hover:underline">Read the full Terms of Use and Medical Disclaimer</a> and our{' '}
          <a href="#/privacy" className="text-link hover:underline">Privacy Policy</a>.
        </p>
        <p className="mt-3">
          Statistics on this page come from KFF and The Commonwealth Fund. Examples shown are illustrative.
        </p>
        <div className="mt-6 flex flex-col gap-4 border-t border-hairline pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {BRAND.name}, operated by {LEGAL.company}. All rights reserved.</p>
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className="text-ink/80 hover:text-ink hover:underline">
                {l.label}
              </a>
            ))}
            <a href="#/privacy" className="text-ink/80 hover:text-ink hover:underline">Privacy Policy</a>
            <a href="#/terms" className="text-ink/80 hover:text-ink hover:underline">Terms &amp; Medical Disclaimer</a>
          </nav>
        </div>
      </div>
    </footer>
  )
}
