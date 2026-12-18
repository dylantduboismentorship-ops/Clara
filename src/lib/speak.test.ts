import { describe, expect, it } from 'vitest'
import { pieces } from './speak'

describe("splitting what Clara says", () => {
  it('keeps every word, in order, at sentence ends', () => {
    const text = 'Your blood pressure was 128 over 82.  Dr. Patel wants to recheck it!   Any questions? Call the office'
    const out = pieces(text)
    expect(out.join(' ')).toBe(text.replace(/\s+/g, ' '))
  })

  it('starts with a short piece so she begins talking quickly, then reads in bigger pieces', () => {
    const sentence = 'This is one sentence of a longer recap that keeps going. '
    const out = pieces(sentence.repeat(60))
    expect(out[0].length).toBeLessThanOrEqual(220)
    expect(out.slice(1, -1).every((p) => p.length > 220 && p.length <= 900)).toBe(true)
    expect(out.every((p) => p.length <= 2400)).toBe(true)
  })

  it('still fits one request when a single "sentence" is enormous', () => {
    const out = pieces('word '.repeat(1500))
    expect(out.every((p) => p.length <= 2400)).toBe(true)
    expect(out.join(' ').split(' ').length).toBe(1500)
  })
})
