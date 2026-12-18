import { BRAND } from '../content/brand'
import { LEGAL } from '../content/legal'

const A = BRAND.assistant

/**
 * The agreement checkbox. Same words as AGREEMENT_TEXT in content/legal.ts (that copy is what gets saved),
 * with the Terms and Privacy Policy as links that open in a new tab so nothing typed here is lost.
 */
export function AgreementCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[18px] bg-white p-4 text-left ring-1 ring-control">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-[#0071e3]"
        required
      />
      <span className="text-[13px] leading-[1.55] text-ink">
        I understand that {A} is an AI assistant, not a doctor, nurse or pharmacist, and that nothing {A} or this site tells me
        is medical advice. I will talk to my own doctor or pharmacist before making any decision about my health or my medicines.
        I agree to the{' '}
        <a href="/#/terms" target="_blank" rel="noopener" className="font-semibold text-link hover:underline">
          Terms of Use and Medical Disclaimer
        </a>{' '}
        and the{' '}
        <a href="/#/privacy" target="_blank" rel="noopener" className="font-semibold text-link hover:underline">
          Privacy Policy
        </a>
        , and I release and hold harmless {LEGAL.company}, its owners and its technology providers from any claim arising from
        decisions I make using {A}.
      </span>
    </label>
  )
}
