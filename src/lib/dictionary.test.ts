import { describe, expect, it } from 'vitest'
import { editDistance, norm, rankRows, type Row } from './dictionary'

// rows as the build writes them: sorted by rank (plainest source first), then length
const rows: Row[] = [
  ['Diabetes', 1, 0],
  ['Diabetes Insipidus', 2, 0],
  ['Diabetic Foot', 3, 0],
  ['Type 2 Diabetes', 4, 0],
  ['Diabetes Mellitus', 5, 3],
  ['Diastolic pressure', 6, 1],
  ['DM', 5, 8], // alias pointing at Diabetes Mellitus
]
const keys = rows.map((r) => norm(r[0]))

describe('dictionary search', () => {
  it('puts the exact word first, then terms that start with it, then terms that contain it', () => {
    const hits = rankRows(rows, keys, 'diabetes')
    expect(hits.map((h) => [h.name, h.match])).toEqual([
      ['Diabetes', 'exact'],
      ['Diabetes Insipidus', 'starts'],
      ['Diabetes Mellitus', 'starts'],
      ['Type 2 Diabetes', 'word'],
    ])
  })

  it('finds a word inside a longer name', () => {
    expect(rankRows(rows, keys, 'foot').map((h) => h.name)).toEqual(['Diabetic Foot'])
  })

  it('forgives a typo', () => {
    const hits = rankRows(rows, keys, 'diabetis')
    expect(hits[0]).toMatchObject({ name: 'Diabetes', match: 'close' })
  })

  it('shows each term once even when found by two names', () => {
    expect(rankRows(rows, keys, 'd').filter((h) => h.id === 5)).toHaveLength(1)
  })

  it('shows a name once when two sources both use it', () => {
    const r: Row[] = [['Hypertension', 10, 0], ['Hypertension', 11, 3]]
    expect(rankRows(r, r.map((x) => norm(x[0])), 'hypertension')).toEqual([{ name: 'Hypertension', id: 10, match: 'exact' }])
  })

  it('ignores capitals, accents and punctuation', () => {
    expect(norm("Crohn’s Disease")).toBe('crohns disease')
    expect(norm('Sjögren')).toBe('sjogren')
  })

  it('measures spelling distance', () => {
    expect(editDistance('diabetis', 'diabetes', 2)).toBe(1)
    expect(editDistance('kitten', 'sitting', 1)).toBe(2)
  })
})
