import { BRAND } from './brand'

/**
 * The legal basics in one place. Before launch:
 * - put your company's exact legal name in `company` (for example "Clara Health LLC")
 * - have a Florida health-care attorney review the Terms page (src/components/tools/TermsPage.tsx)
 * When you change the Terms in a meaningful way, change TERMS_VERSION: everyone is asked to agree again.
 */
export const LEGAL = {
  company: BRAND.name,
  state: 'Florida',
  venue: 'Hillsborough County, Florida',
  effective: 'December 17, 2026',
}

export const TERMS_VERSION = '2026-12-17'

/** The one-line disclaimer used across the site. */
export const NOT_MEDICAL_ADVICE = `${BRAND.assistant} is an AI assistant, not a doctor, nurse or pharmacist. Nothing on this site is medical advice. Always check with your doctor or pharmacist before making any health decision. In an emergency, call 911.`

/** The exact words people agree to when they create an account. Shown next to the checkbox and saved with their agreement. */
export const AGREEMENT_TEXT = `I understand that ${BRAND.assistant} is an AI assistant, not a doctor, nurse or pharmacist, and that nothing ${BRAND.assistant} or this site tells me is medical advice. I will talk to my own doctor or pharmacist before making any decision about my health or my medicines. I agree to the Terms of Use and Medical Disclaimer, and I release and hold harmless ${LEGAL.company}, its owners and its technology providers from any claim arising from decisions I make using ${BRAND.assistant}.`
