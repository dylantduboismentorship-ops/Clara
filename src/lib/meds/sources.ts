import type { Refill } from '../refills'
/**
 * Where medication facts come from. All free U.S. government services that allow
 * calls straight from the browser:
 *   - RxNorm / RxNav (National Library of Medicine): drug names, brands, ingredients
 *   - RxClass (NLM, from FDA labeling): what kind of drug it is (e.g. "NSAID", "CYP3A4 inhibitor")
 *   - openFDA drug labels (FDA): the official prescribing information, including the
 *     interactions, warnings and contraindications sections
 */

const RXNAV = 'https://rxnav.nlm.nih.gov/REST'
const OPENFDA = 'https://api.fda.gov/drug/label.json'

type Fetch = typeof fetch

export type Ingredient = { rxcui: string; name: string }

export type Med = {
  id: string
  /** what the person typed or picked: "Lipitor", "fish oil" */
  name: string
  ingredients: Ingredient[]
  /** free text the person adds, e.g. "20 mg at night" */
  dose?: string
  /** refill tracking, when they turn it on */
  refill?: Refill
}

async function json<T>(url: string, f: Fetch): Promise<T> {
  const res = await f(url)
  if (res.status === 404) return {} as T
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`)
  return res.json() as Promise<T>
}

/* ---------- names, for the search box ---------- */

let namesPromise: Promise<string[]> | null = null

/** Every drug, brand and supplement name RxNorm knows (~28,000), loaded once. */
export function loadDrugNames(f: Fetch = fetch): Promise<string[]> {
  namesPromise ??= json<{ displayTermsList?: { term: string[] } }>(`${RXNAV}/displaynames.json`, f)
    .then((j) => j.displayTermsList?.term ?? [])
    .catch((e) => {
      namesPromise = null
      throw e
    })
  return namesPromise
}

/** Suggestions as someone types: whole-name starts first, then word starts; simple products before combinations. */
export function suggestNames(all: string[], query: string, max = 8): string[] {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  const starts: string[] = []
  const words: string[] = []
  for (const n of all) {
    const l = n.toLowerCase()
    if (l.startsWith(q)) starts.push(n)
    else if (l.includes(` ${q}`) || l.includes(`/${q}`)) words.push(n)
  }
  const score = (n: string) => (n.includes('/') ? 1000 : 0) + (/\d/.test(n) ? 500 : 0) + n.length
  return [...starts.sort((a, b) => score(a) - score(b)), ...words.sort((a, b) => score(a) - score(b))]
    .slice(0, max)
    .map(prettyName)
}

/** RxNorm writes "metFORMIN" (tall-man lettering) and lowercase generics; show "Metformin". */
export const prettyName = (n: string) => {
  const t = /[a-z][A-Z]{2,}/.test(n) ? n.toLowerCase() : n
  return t.replace(/(^|[\s/(-])([a-z])/g, (_, p, c) => p + c.toUpperCase())
}

/* ---------- name → ingredients ---------- */

type RxProps = { properties?: { rxcui: string; name: string; tty: string } }
type Related = { relatedGroup?: { conceptGroup?: { tty: string; conceptProperties?: { rxcui: string; name: string }[] }[] } }

/** "Lipitor" → [atorvastatin]; "Tylenol PM" → [acetaminophen, diphenhydramine]. Null if RxNorm doesn't know it. */
export async function resolveIngredients(name: string, f: Fetch = fetch): Promise<Ingredient[] | null> {
  const id = await json<{ idGroup?: { rxnormId?: string[] } }>(`${RXNAV}/rxcui.json?name=${encodeURIComponent(name)}&search=2`, f)
  const rxcui = id.idGroup?.rxnormId?.[0]
  if (!rxcui) return null
  const props = await json<RxProps>(`${RXNAV}/rxcui/${rxcui}/properties.json`, f)
  const p = props.properties
  if (p && (p.tty === 'IN' || p.tty === 'PIN')) return [{ rxcui: p.rxcui, name: p.name.toLowerCase() }]
  const rel = await json<Related>(`${RXNAV}/rxcui/${rxcui}/related.json?tty=IN`, f)
  const ins = rel.relatedGroup?.conceptGroup?.flatMap((g) => g.conceptProperties ?? []) ?? []
  return ins.length ? ins.map((c) => ({ rxcui: c.rxcui, name: c.name.toLowerCase() })) : p ? [{ rxcui: p.rxcui, name: p.name.toLowerCase() }] : null
}

/* ---------- what kind of drug ---------- */

type ClassInfo = { rxclassDrugInfoList?: { rxclassDrugInfo: { rxclassMinConceptItem: { className: string; classType: string } }[] } }

/** FDA-label drug classes: established class (EPC) and how it works (MoA), e.g. "Cytochrome P450 3A4 Inhibitors". */
export async function drugClasses(rxcui: string, f: Fetch = fetch): Promise<string[]> {
  const j = await json<ClassInfo>(`${RXNAV}/rxclass/class/byRxcui.json?rxcui=${rxcui}&relaSource=FDASPL`, f)
  const items = j.rxclassDrugInfoList?.rxclassDrugInfo ?? []
  return [...new Set(items.filter((i) => /EPC|MOA/i.test(i.rxclassMinConceptItem.classType)).map((i) => i.rxclassMinConceptItem.className))]
}

/* ---------- the FDA label ---------- */

export const LABEL_SECTIONS = [
  'boxed_warning',
  'contraindications',
  'drug_interactions',
  'warnings_and_cautions',
  'warnings',
  'precautions',
  'do_not_use',
  'ask_doctor_or_pharmacist',
  'stop_use',
] as const
export type LabelSection = (typeof LABEL_SECTIONS)[number]
export type Label = { title: string; setId?: string; sections: Partial<Record<LabelSection, string>> }

type FdaResult = { set_id?: string; openfda?: { generic_name?: string[]; brand_name?: string[]; product_type?: string[] } } & Partial<Record<LabelSection, string[]>>

/**
 * The official label for one ingredient. Picks a single-ingredient label, preferring the
 * prescription label (it has the full interactions section) over over-the-counter.
 */
export async function fetchLabel(ingredient: string, f: Fetch = fetch): Promise<Label | null> {
  const q = encodeURIComponent(`openfda.generic_name:"${ingredient}"`)
  const j = await json<{ results?: FdaResult[] }>(`${OPENFDA}?search=${q}&limit=20`, f)
  const results = j.results ?? []
  const single = (r: FdaResult) => {
    const g = (r.openfda?.generic_name?.[0] ?? '').toLowerCase()
    return g.includes(ingredient.toLowerCase()) && !/ and |,|\//.test(g)
  }
  const size = (r: FdaResult) => LABEL_SECTIONS.reduce((n, s) => n + (r[s]?.join(' ').length ?? 0), 0)
  const ranked = results
    .filter(single)
    .sort((a, b) => {
      const rx = (r: FdaResult) => (r.openfda?.product_type?.[0]?.includes('PRESCRIPTION') ? 1 : 0)
      return rx(b) - rx(a) || Number(!!b.drug_interactions) - Number(!!a.drug_interactions) || size(b) - size(a)
    })
  const best = ranked[0] ?? results[0]
  if (!best) return null
  const sections: Label['sections'] = {}
  for (const s of LABEL_SECTIONS) if (best[s]?.length) sections[s] = best[s]!.join('\n')
  return { title: best.openfda?.brand_name?.[0] ?? ingredient, setId: best.set_id, sections }
}

export const dailyMedUrl = (setId?: string) => (setId ? `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${setId}` : undefined)
