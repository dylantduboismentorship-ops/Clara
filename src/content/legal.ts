import { BRAND } from './brand'

/**
 * The legal basics in one place. Before launch:
 * - put your company's exact legal name in `company` (for example "Clara Health LLC")
 * - put the email address people use for privacy requests in `privacyEmail` (it shows on the Privacy Policy)
 * - put the email address people use for billing and refund questions in `supportEmail` (it shows in the Terms).
 *   It can be the same address as `privacyEmail`.
 * - have a Florida health-care attorney review the Terms page (src/components/tools/TermsPage.tsx)
 *   and the Privacy Policy (src/components/tools/PrivacyPage.tsx)
 * When you change the Terms in a meaningful way, change TERMS_VERSION: everyone is asked to agree again.
 */
export const LEGAL = {
  /** The legal company that runs In Your Corner and Clara. Must match the Twilio and Stripe registrations. */
  company: 'DuBois Enterprises, LLC',
  state: 'Florida',
  venue: 'Hillsborough County, Florida',
  effective: 'December 19, 2026',
  privacyEffective: 'December 19, 2026',
  /** Where people send privacy requests. Empty shows a placeholder on the Privacy Policy. */
  privacyEmail: 'support@hiclara.net',
  /** Where people send billing and refund questions. Empty shows a placeholder in the Terms. */
  supportEmail: 'support@hiclara.net',
}

export const TERMS_VERSION = '2026-12-19.1'

/** The one-line disclaimer used across the site. */
export const NOT_MEDICAL_ADVICE = `${BRAND.assistant} is an AI assistant, not a doctor, nurse or pharmacist. Nothing on this site is medical advice. Always check with your doctor or pharmacist before making any health decision. In an emergency, call 911.`

/** The exact words people agree to when they create an account. Shown next to the checkbox and saved with their agreement. */
export const AGREEMENT_TEXT = `I understand that ${BRAND.assistant} is an AI assistant, not a doctor, nurse or pharmacist, and that nothing ${BRAND.assistant} or this site tells me is medical advice. I will talk to my own doctor or pharmacist before making any decision about my health or my medicines. I agree to the Terms of Use and Medical Disclaimer and the Privacy Policy, and I release and hold harmless ${LEGAL.company}, its owners and its technology providers from any claim arising from decisions I make using ${BRAND.assistant}.`
