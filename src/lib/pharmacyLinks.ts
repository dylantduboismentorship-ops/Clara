/**
 * Each big pharmacy chain's own online refill page, so Clara can offer a one-tap "Refill at CVS".
 * Clara only links there. The person places the refill themselves, on the pharmacy's site.
 *
 * Matched on the pharmacy's name from the NPI Registry (e.g. "CVS Pharmacy #04512",
 * "Walmart Pharmacy 10-8861"). Pages checked by hand on 2026-12-18.
 */

export type RefillLink = { chain: string; url: string }

const CHAINS: [RegExp, RefillLink][] = [
  [/\bcvs\b/i, { chain: 'CVS', url: 'https://www.cvs.com/content/refill' }],
  // Target's pharmacies are run by CVS and refill through cvs.com
  [/^target\b/i, { chain: 'CVS', url: 'https://www.cvs.com/content/refill' }],
  [/walgreen/i, { chain: 'Walgreens', url: 'https://www.walgreens.com/rx-checkout/guest-express-refill' }],
  [/publix/i, { chain: 'Publix', url: 'https://rx.publix.com/en/mypatients' }],
  [/wal-?mart/i, { chain: 'Walmart', url: 'https://www.walmart.com/health-and-wellness/pharmacy/user/refill' }],
  [/\bsam'?s\s*(club|pharmacy)/i, { chain: "Sam's Club", url: 'https://www.samsclub.com/health-and-wellness/pharmacy/user/refill' }],
  [/costco/i, { chain: 'Costco', url: 'https://rx.costco.com/prescriptions/refill' }],
]

// Specialty, mail-order and long-term-care pharmacies under a chain's name don't use its retail refill page
const NOT_RETAIL = /specialty|caremark|infusion|omnicare|long.?term|mail|home delivery|compound/i

export function refillLink(pharmacyName?: string | null): RefillLink | null {
  const name = pharmacyName?.trim()
  if (!name || NOT_RETAIL.test(name)) return null
  return CHAINS.find(([re]) => re.test(name))?.[1] ?? null
}
