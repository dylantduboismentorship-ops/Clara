/**
 * Runs the checker against real data: RxNorm ingredients, RxClass drug classes and FDA labels
 * downloaded from the live services into __fixtures__/meds.json (all public domain).
 * Each pair below is a well-known interaction a pharmacist would flag.
 */
import { describe, expect, it } from 'vitest'
import fixtures from './__fixtures__/meds.json'
import { checkInteractions, type CheckedMed } from './interactions'
import { suggestNames, prettyName } from './sources'

const med = (name: keyof typeof fixtures): CheckedMed => ({
  id: name,
  name,
  ingredients: (fixtures[name] as { ingredients: CheckedMed['ingredients'] }).ingredients,
})

const check = (...names: (keyof typeof fixtures)[]) => checkInteractions(names.map(med))
const pair = (r: ReturnType<typeof checkInteractions>, a: string, b: string) => r.pairs.find((p) => [p.a, p.b].sort().join() === [a, b].sort().join())

describe('known interactions from FDA labels', () => {
  it('warfarin + ibuprofen: bleeding', () => {
    const p = pair(check('Coumadin', 'Advil'), 'Coumadin', 'Advil')
    expect(p).toBeDefined()
    expect(p!.effects).toContain('bleeding')
  })

  it('simvastatin + clarithromycin: serious (contraindicated, muscle damage)', () => {
    const p = pair(check('simvastatin', 'clarithromycin'), 'simvastatin', 'clarithromycin')
    expect(p?.severity).toBe('serious')
    expect(p!.evidence.some((e) => e.section === 'contraindications')).toBe(true)
  })

  it('sertraline + tramadol: serotonin syndrome', () => {
    const p = pair(check('Zoloft', 'tramadol'), 'Zoloft', 'tramadol')
    expect(p!.effects).toContain('serotonin syndrome, a dangerous reaction')
  })

  it('lisinopril + spironolactone: high potassium', () => {
    const p = pair(check('lisinopril', 'spironolactone'), 'lisinopril', 'spironolactone')
    expect(p!.effects).toContain('high potassium')
  })

  it('clopidogrel + omeprazole: serious (label says avoid)', () => {
    const p = pair(check('clopidogrel', 'omeprazole'), 'clopidogrel', 'omeprazole')
    expect(p?.severity).toBe('serious')
  })

  it("warfarin + St. John's wort: caught from the warfarin label even though herbs have no label", () => {
    const r = check('Coumadin', "St. John's wort extract")
    expect(pair(r, 'Coumadin', "St. John's wort extract")).toBeDefined()
    expect(r.noLabel).toEqual(["St. John's wort extract"])
  })

  it('warfarin + apixaban: two blood thinners', () => {
    const p = pair(check('Coumadin', 'Eliquis'), 'Coumadin', 'Eliquis')
    expect(p!.effects).toContain('bleeding')
  })

  it('every finding quotes the label it came from', () => {
    const r = check('Coumadin', 'Advil', 'simvastatin', 'clarithromycin')
    for (const p of r.pairs) for (const e of p.evidence) {
      expect(e.text.length).toBeGreaterThan(20)
      expect(e.text.length).toBeLessThan(420)
    }
  })
})

describe('doubling up', () => {
  it('Tylenol + Tylenol PM: same ingredient (acetaminophen), serious', () => {
    const d = check('Tylenol', 'Tylenol PM').duplicates[0]
    expect(d).toMatchObject({ sameIngredient: true, what: 'acetaminophen', severity: 'serious' })
  })

  it('Advil + Aleve: two of the same type of medicine (NSAIDs)', () => {
    const d = check('Advil', 'Aleve').duplicates[0]
    expect(d).toMatchObject({ sameIngredient: false, severity: 'caution' })
    expect(d.what).toMatch(/Anti-inflammatory|Cyclooxygenase/i)
  })
})

describe('food and drink', () => {
  it('flags grapefruit for simvastatin and alcohol for acetaminophen', () => {
    const r = check('simvastatin', 'Tylenol')
    expect(r.foods.find((f) => f.med === 'simvastatin' && f.item === 'grapefruit')).toBeDefined()
    expect(r.foods.find((f) => f.med === 'Tylenol' && f.item === 'alcohol')).toBeDefined()
  })
})

describe('no false alarms on unrelated pairs', () => {
  it('fish oil + metformin: nothing found', () => {
    const r = check('fish oil', 'metformin')
    expect(r.pairs).toEqual([])
    expect(r.duplicates).toEqual([])
  })

  it('ibuprofen + metformin: the label says they were tested together and did not affect each other', () => {
    expect(pair(check('Advil', 'metformin'), 'Advil', 'metformin')).toBeUndefined()
  })

  it('simvastatin + apixaban: "has not been associated with bleeding" is not a warning', () => {
    expect(pair(check('simvastatin', 'Eliquis'), 'simvastatin', 'Eliquis')).toBeUndefined()
  })

  it('spironolactone is not mistaken for an iron supplement ("sp-iron-olactone")', () => {
    expect(pair(check('spironolactone', 'omeprazole'), 'spironolactone', 'omeprazole')).toBeUndefined()
  })

  it('names the effect from the label table heading: simvastatin + clarithromycin → muscle damage', () => {
    expect(pair(check('simvastatin', 'clarithromycin'), 'simvastatin', 'clarithromycin')!.effects).toEqual(['muscle damage'])
  })

  it('a single medicine has no pairs', () => {
    expect(check('lisinopril').pairs).toEqual([])
  })
})

describe('name search', () => {
  const names = ['metFORMIN', 'metFORMIN / pioglitazone', 'lipitor', 'atorvastatin', 'atorvastatin / ezetimibe', "st. john's wort extract", 'tylenol', 'tylenol pm']
  it('suggests simple products first and tidies the capitals', () => {
    expect(suggestNames(names, 'met')).toEqual(['Metformin', 'Metformin / Pioglitazone'])
    expect(suggestNames(names, 'ator')[0]).toBe('Atorvastatin')
    expect(suggestNames(names, 'john')).toEqual(["St. John's Wort Extract"])
    expect(suggestNames(names, 't')).toEqual([])
  })
  it('keeps brand capitals', () => {
    expect(prettyName('Tylenol PM')).toBe('Tylenol PM')
  })
})
