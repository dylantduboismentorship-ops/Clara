import { describe, expect, it } from 'vitest'
import { refillLink } from './pharmacyLinks'

describe('refillLink', () => {
  it('finds the chain from the registry name', () => {
    expect(refillLink('CVS Pharmacy #04512')?.chain).toBe('CVS')
    expect(refillLink('Walgreens #05016')?.chain).toBe('Walgreens')
    expect(refillLink('Publix')?.chain).toBe('Publix')
    expect(refillLink('Walmart Pharmacy 10-8861')?.chain).toBe('Walmart')
    expect(refillLink("Sam's Pharmacy10-4828")?.chain).toBe("Sam's Club")
    expect(refillLink('Costco Wholesale Corporation')?.chain).toBe('Costco')
    expect(refillLink('Target')?.chain).toBe('CVS')
  })

  it('gives the chain page', () => {
    expect(refillLink('Walgreens #06156')?.url).toBe('https://www.walgreens.com/rx-checkout/guest-express-refill')
  })

  it('skips specialty pharmacies, independents and blanks', () => {
    expect(refillLink('CVS/Specialty or Carelonrx Specialty Pharmacy #48226')).toBeNull()
    expect(refillLink('Northdale Pharmacy')).toBeNull()
    expect(refillLink("Sam's Drugs")).toBeNull()
    expect(refillLink('')).toBeNull()
    expect(refillLink(undefined)).toBeNull()
  })
})
