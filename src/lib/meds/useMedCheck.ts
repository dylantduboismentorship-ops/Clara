import { useEffect, useState } from 'react'
import pgxData from '../../content/pgx.json'
import { checkInteractions, type CheckedMed, type Report } from './interactions'
import { drugClasses, fetchLabel, type Ingredient, type Label, type Med } from './sources'

type Info = { classes: string[]; label: Label | null }
const cache = new Map<string, Promise<Info>>()

/** Classes and FDA label for one ingredient, fetched once per visit. */
function ingredientInfo(i: Ingredient): Promise<Info> {
  let p = cache.get(i.rxcui)
  if (!p) {
    p = Promise.all([drugClasses(i.rxcui).catch(() => []), fetchLabel(i.name)]).then(([classes, label]) => ({ classes, label }))
    p.catch(() => cache.delete(i.rxcui))
    cache.set(i.rxcui, p)
  }
  return p
}

export type GeneNote = { medId: string; medName: string; drug: string; genes: { gene: string; level: string; fdaLabel?: string }[]; url?: string }

type PgxDrug = { drug: string; genes: GeneNote['genes']; url?: string }
const PGX = (pgxData as { drugs: Record<string, PgxDrug> }).drugs
const PGX_BY_NAME = new Map(Object.values(PGX).map((d) => [d.drug.toLowerCase(), d]))

/** Medicines where CPIC says a genetic test result should change the prescription. */
export function geneNotes(meds: Med[]): GeneNote[] {
  const out: GeneNote[] = []
  for (const m of meds) {
    for (const i of m.ingredients) {
      const d = PGX[i.rxcui] ?? PGX_BY_NAME.get(i.name.toLowerCase())
      if (d) out.push({ medId: m.id, medName: m.name, drug: d.drug, genes: d.genes, url: d.url })
    }
  }
  return out
}

export type MedCheck = {
  report: Report | null
  checking: boolean
  failed: string[] // med names whose label couldn't be fetched (network)
}

export function useMedCheck(meds: Med[]): MedCheck {
  const [state, setState] = useState<MedCheck>({ report: null, checking: false, failed: [] })
  const signature = meds.map((m) => `${m.id}:${m.ingredients.map((i) => i.rxcui).join('+')}`).join('|')

  useEffect(() => {
    if (meds.length === 0) {
      setState({ report: null, checking: false, failed: [] })
      return
    }
    let live = true
    setState((s) => ({ ...s, checking: true }))
    const failed: string[] = []
    Promise.all(
      meds.map(async (m): Promise<CheckedMed> => ({
        id: m.id,
        name: m.name,
        ingredients: await Promise.all(
          m.ingredients.map(async (i) => {
            try {
              return { ...i, ...(await ingredientInfo(i)) }
            } catch {
              failed.push(m.name)
              return { ...i, classes: [], label: null }
            }
          }),
        ),
      })),
    ).then((checked) => {
      if (!live) return
      setState({ report: checkInteractions(checked), checking: false, failed: [...new Set(failed)] })
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  return state
}
