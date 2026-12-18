import { ShieldAlert } from 'lucide-react'
import { BRAND } from '../content/brand'

const A = BRAND.assistant

/** A thin strip above the menu on every page. */
export function DisclaimerBar() {
  return (
    <div className="bg-ink px-5 py-2 text-center text-[12px] leading-[1.45] text-white/85 sm:px-8 print:hidden">
      <span className="font-semibold text-white">{A} is not a doctor.</span> Nothing on this site is medical advice. Always check
      with your doctor or pharmacist. In an emergency, call 911.{' '}
      <a href="#/terms" className="whitespace-nowrap underline underline-offset-2 hover:text-white">
        Full disclaimer
      </a>
    </div>
  )
}

/** The notice at the top of every tool page. Prints with the page. */
export function DisclaimerCard({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-start gap-3 rounded-[20px] bg-white p-4 ring-1 ring-control sm:p-5 ${className}`} role="note">
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-launch" />
      <p className="text-[14px] leading-[1.55] text-ink">
        <span className="font-semibold">{A} is not a doctor, and this is not medical advice.</span> {A} is an AI assistant. Always check
        with your doctor or pharmacist before making any decision about your health or your medicines. In an emergency, call 911.{' '}
        <a href="#/terms" className="text-link hover:underline print:hidden">
          Read the full disclaimer
        </a>
      </p>
    </div>
  )
}

/** One small line, for under results, recaps and answers. */
export function DisclaimerLine({ className = '' }: { className?: string }) {
  return (
    <p className={`text-[13px] leading-[1.55] text-steel ${className}`}>
      {A} is an AI assistant, not a doctor or pharmacist, and this is not medical advice. Check with your doctor or pharmacist
      before acting on it. In an emergency, call 911.
    </p>
  )
}
