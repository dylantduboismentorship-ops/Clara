import type { Label, LabelSection } from './sources'

/**
 * Finds where the official FDA labels of a person's medicines mention each other.
 *
 * How it works: for every pair (A, B), it searches A's label for B by ingredient name,
 * by B's drug class in the words labels use ("NSAIDs", "CYP3A4 inhibitors", "serotonergic
 * drugs"), and, for supplements, by the herb's common names. Each match keeps the FDA's own
 * sentence as the evidence. It also flags duplicate ingredients and two of the same type of
 * medicine, and label warnings about grapefruit and alcohol.
 *
 * It is a screening aid, not a complete interaction database: it only knows what labels say.
 */

export type CheckedMed = {
  id: string
  name: string
  ingredients: { rxcui: string; name: string; classes: string[]; label: Label | null }[]
}

export type Severity = 'serious' | 'caution'

export type Evidence = { fromMed: string; section: LabelSection; text: string; focus?: string; at?: number }

export type PairFinding = {
  kind: 'interaction'
  a: string // med ids
  b: string
  severity: Severity
  effects: string[] // plain words: "bleeding", "serotonin syndrome"
  evidence: Evidence[]
}

export type DuplicateFinding = { kind: 'duplicate'; a: string; b: string; severity: Severity; what: string; sameIngredient: boolean }

export type FoodFinding = { kind: 'food'; med: string; item: 'grapefruit' | 'alcohol'; evidence: Evidence }

export type Report = {
  pairs: PairFinding[]
  duplicates: DuplicateFinding[]
  foods: FoodFinding[]
  noLabel: string[] // med ids without any FDA label (usually supplements)
}

/* ---------- vocabulary ---------- */

const SECTION_LABEL: Record<LabelSection, string> = {
  boxed_warning: 'Boxed warning',
  contraindications: 'Do not use together',
  drug_interactions: 'Drug interactions',
  warnings_and_cautions: 'Warnings',
  warnings: 'Warnings',
  precautions: 'Precautions',
  do_not_use: 'Do not use',
  ask_doctor_or_pharmacist: 'Ask a doctor or pharmacist',
  stop_use: 'Stop use',
}
export const sectionName = (s: LabelSection) => SECTION_LABEL[s]

/** Drug class (as RxClass names it) → how labels refer to it. */
const CLASS_WORDS: [RegExp, string[]][] = [
  [/Nonsteroidal Anti-inflammatory|Cyclooxygenase Inhibitor/i, ['NSAIDs?', 'nonsteroidal anti-?inflammatory (drugs?|agents?|medications?)', 'pain relievers?/fever reducers?']],
  [/HMG-CoA Reductase|Hydroxymethylglutaryl/i, ['statins?', 'HMG-CoA reductase inhibitors?']],
  [/Macrolide/i, ['macrolides?( antibiotics?)?']],
  [/Cytochrome P450 3A4? Inhibitor/i, ['(strong |moderate |potent )?(CYP ?3A4?|cytochrome P450 3A4?) inhibitors?', 'inhibitors of (CYP ?3A4?|cytochrome P450 3A4?)']],
  [/Cytochrome P450 3A4? Inducer/i, ['(strong |moderate )?(CYP ?3A4?|cytochrome P450 3A4?) inducers?', 'inducers of (CYP ?3A4?|cytochrome P450 3A4?)']],
  [/Cytochrome P450 2D6 Inhibitor/i, ['(strong |moderate )?(CYP ?2D6|cytochrome P450 2D6) inhibitors?', 'inhibitors of (CYP ?2D6|cytochrome P450 2D6)']],
  [/Cytochrome P450 2C9 Inhibitor/i, ['(CYP ?2C9|cytochrome P450 2C9) inhibitors?', 'inhibitors of CYP ?2C9']],
  [/Cytochrome P450 2C19 Inhibitor/i, ['(strong |moderate )?(CYP ?2C19|cytochrome P450 2C19) inhibitors?', 'inhibitors of CYP ?2C19']],
  [/P-Glycoprotein Inhibitor/i, ['(P-gp|P-glycoprotein) inhibitors?', 'inhibitors of (P-gp|P-glycoprotein)']],
  [/Serotonin Reuptake Inhibitor|Serotonin Uptake Inhibitor|Serotonin and Norepinephrine Reuptake/i, ['SSRIs?', 'SNRIs?', '(selective )?serotonin (and norepinephrine )?reuptake inhibitors?', 'serotonergic (drugs?|agents?|medications?)', 'antidepressants?']],
  [/Monoamine Oxidase Inhibitor/i, ['MAOIs?', 'MAO inhibitors?', 'monoamine oxidase inhibitors?', 'serotonergic (drugs?|agents?)']],
  [/Tricyclic Antidepressant/i, ['tricyclic antidepressants?', 'TCAs?', 'serotonergic (drugs?|agents?)', 'antidepressants?']],
  [/Serotonin-1b and Serotonin-1d Receptor Agonist/i, ['triptans?', 'serotonergic (drugs?|agents?)']],
  [/Opioid Agonist/i, ['opioids?( analgesics?| agonists?)?', 'narcotics?', 'CNS depressants?', 'central nervous system depressants?']],
  [/Benzodiazepine/i, ['benzodiazepines?', 'CNS depressants?', 'central nervous system depressants?', 'sedatives?', 'tranquilizers?']],
  [/Angiotensin Converting Enzyme Inhibitor|Angiotensin-converting/i, ['ACE inhibitors?', 'angiotensin[- ]converting enzyme inhibitors?', 'renin-angiotensin', 'RAS (inhibitors?|blockers?)']],
  [/Angiotensin 2 Receptor Blocker|Angiotensin II Receptor/i, ['ARBs?', 'angiotensin (II )?receptor (blockers?|antagonists?)', 'renin-angiotensin', 'RAS (inhibitors?|blockers?)']],
  [/Aldosterone Antagonist|Potassium-sparing/i, ['potassium-sparing diuretics?', 'aldosterone antagonists?', 'mineralocorticoid receptor antagonists?']],
  [/Thiazide/i, ['thiazides?( diuretics?)?', 'diuretics?']],
  [/Loop Diuretic/i, ['loop diuretics?', 'diuretics?']],
  [/beta-Adrenergic Blocker|Adrenergic beta-Antagonist/i, ['beta[- ]?blockers?', 'beta-adrenergic blocking agents?', 'beta-adrenergic (blockers?|antagonists?)']],
  [/Calcium Channel Blocker|Calcium Channel Antagonist/i, ['calcium channel blockers?']],
  [/Vitamin K Antagonist|Vitamin K Inhibitor/i, ['anticoagulants?', 'oral anticoagulants?', 'vitamin K antagonists?', 'blood thinners?', 'coumarins?']],
  [/Factor Xa Inhibitor|Thrombin Inhibitor|Anti-coagulant/i, ['(?<!coumarin )anticoagulants?', '(?<!coumarin )oral anticoagulants?', 'blood thinners?', 'factor Xa inhibitors?']],
  [/P2Y12|Platelet Aggregation Inhibitor/i, ['antiplatelet (agents?|drugs?|medications?)', 'platelet (aggregation )?inhibitors?', 'P2Y12 inhibitors?']],
  [/Proton Pump Inhibitor/i, ['proton pump inhibitors?', 'PPIs?', 'acid[- ]reducing (agents?|drugs?)']],
  [/Histamine-2 Receptor Antagonist/i, ['H2[- ](receptor )?(blockers?|antagonists?)', 'acid[- ]reducing (agents?|drugs?)']],
  [/Histamine-1 Receptor Antagonist/i, ['antihistamines?']],
  [/Sulfonylurea/i, ['sulfonylureas?', 'insulin secretagogues?']],
  [/Insulin/i, ['insulins?']],
  [/Corticosteroid/i, ['corticosteroids?', 'glucocorticoids?']],
  [/Thyroid/i, ['thyroid (hormones?|replacement)']],
  [/Antiepileptic|Anticonvulsant/i, ['antiepileptic (drugs?|agents?)', 'anticonvulsants?']],
  [/Fluoroquinolone/i, ['fluoroquinolones?', 'quinolones?']],
]

/** Supplements and minerals → the names labels use for them. */
const SUPPLEMENT_WORDS: [RegExp, string[]][] = [
  [/\b(st\.? john)\b/i, ["St\\.? John'?s[- ]wort", 'hypericum']],
  [/\b(fish oil|omega-3)\b/i, ['fish oils?', 'omega-3( fatty acids?)?']],
  [/\b(ginkgo)\b/i, ['ginkgo( biloba)?']],
  [/\b(garlic)\b/i, ['garlic']],
  [/\b(ginseng)\b/i, ['ginseng']],
  [/\b(coenzyme q|ubiquinone|coq10)\b/i, ['co-?enzyme Q ?10', 'CoQ ?10', 'ubiquinone']],
  [/\b(turmeric|curcumin)\b/i, ['turmeric', 'curcumin']],
  [/\b(echinacea)\b/i, ['echinacea']],
  [/\b(goldenseal)\b/i, ['goldenseal']],
  [/\b(kava)\b/i, ['kava']],
  [/\b(valerian)\b/i, ['valerian']],
  [/\b(melatonin)\b/i, ['melatonin']],
  [/\b(vitamin k|phytonadione)\b/i, ['vitamin K']],
  [/\b(vitamin e|tocopherol)\b/i, ['vitamin E']],
  [/\b(potassium)\b/i, ['potassium supplements?', 'potassium[- ]containing (salt substitutes?|supplements?)', 'salt substitutes?']],
  [/\b(calcium)\b/i, ['calcium( supplements?)?', 'antacids?']],
  [/\b(magnesium|aluminum hydroxide)\b/i, ['magnesium', 'antacids?']],
  [/\b(iron|ferrous)\b/i, ['iron( supplements?)?']],
]

const LIFE_THREATENING = /life-threatening|fatal|death|profound sedation|respiratory depression/i
// "pharmacokinetics of X and Y were not affected", "no clinically significant interaction"
const NO_EFFECT = /\b(not|no) (clinically )?(significantly |meaningfully )?(affected|altered|changed|significant|relevant|meaningful|important)\b|did not (alter|affect|change|increase|decrease)|no (dose|dosage) adjustment|no (effect|interaction)s? (on|with|was|were)|(has|have) not been (associated|shown|reported)|not associated with|no (clinically )?(significant|meaningful) (pharmacokinetic )?interaction/i
// cross-references ("refer to the prescribing information of…") are pointers, not warnings
export const REFERRAL = /\brefer to\b|for (more )?information (about|on)|see [^.]{0,60}prescribing information/i
const AVOID = /contraindicated|do not (use|take|co-?administer)|avoid (concomitant|co-?administration|use|taking|combining)|should not be (used|taken|co-?administered|combined)|is not recommended|are not recommended|must not be/i
const CO_USE = /concomitant|co-?administ|in combination|combined|together|while (taking|using|on)|patients (taking|receiving|treated with|on)|use (of|with)|used with|taking|interact|increase|decrease|potentiat|risk/i
const SERIOUS_SECTIONS = new Set<LabelSection>(['boxed_warning', 'contraindications', 'do_not_use'])
const CLASS_SECTIONS = new Set<LabelSection>(['boxed_warning', 'contraindications', 'drug_interactions', 'do_not_use', 'ask_doctor_or_pharmacist'])

const EFFECTS: [RegExp, string][] = [
  [/bleed|hemorrhag|hematoma|anticoagulant effect|\bINR\b|prothrombin/i, 'bleeding'],
  [/serotonin syndrome/i, 'serotonin syndrome, a dangerous reaction'],
  [/myopathy|rhabdomyolysis/i, 'muscle damage'],
  [/hyperkalemia|serum potassium/i, 'high potassium'],
  [/hypoglycemia/i, 'low blood sugar'],
  [/respiratory depression|profound sedation|CNS depression|coma/i, 'severe drowsiness or slowed breathing'],
  [/\bQT\b|torsade/i, 'heart rhythm problems'],
  [/hypotension/i, 'low blood pressure'],
  [/renal (impairment|failure|function)|kidney|nephrotox/i, 'kidney problems'],
  [/hepatotox|liver (damage|injury|failure)/i, 'liver problems'],
  [/seizure/i, 'seizures'],
  [/lactic acidosis/i, 'lactic acidosis'],
  [/(increase|raise|elevate|higher)[sd]?\b[^.]{0,80}\b(concentrations?|levels?|exposure|AUC|plasma)/i, 'more of a medicine in your blood'],
  [/(decrease|reduce|lower)[sd]?\b[^.]{0,80}\b(concentrations?|levels?|exposure|effect|efficacy|effectiveness)/i, 'a medicine working less well'],
]

/* ---------- helpers ---------- */

const clean = (s: string) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ')
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const words = (alts: string[]) => new RegExp(`(?<![\\w-])(${alts.join('|')})(?![\\w-])`, 'i')

/** The labels' own names for this ingredient: "warfarin", plus supplement names. */
function nameWords(ingredient: string): string[] {
  const out = [esc(ingredient)]
  for (const [re, alts] of SUPPLEMENT_WORDS) if (re.test(ingredient)) out.push(...alts)
  return out
}

function classWords(classes: string[]): string[] {
  const out: string[] = []
  for (const [re, alts] of CLASS_WORDS) if (classes.some((c) => re.test(c))) out.push(...alts)
  return [...new Set(out)]
}

/** The sentence around a match, trimmed to something readable (labels often flatten tables). */
function excerpt(text: string, index: number, length: number): string {
  let start = text.lastIndexOf('. ', index)
  start = start === -1 ? 0 : start + 2
  let end = text.indexOf('. ', index + length)
  end = end === -1 ? text.length : end + 1
  if (end - start > 360) {
    start = Math.max(start, index - 170)
    end = Math.min(end, index + length + 170)
    const pre = start > 0 ? '…' : ''
    const post = end < text.length ? '…' : ''
    return pre + text.slice(start, end).replace(/^\S*\s/, '').replace(/\s\S*$/, '') + post
  }
  return text.slice(start, end).trim()
}

type Hit = { section: LabelSection; text: string; focus: string; at: number; serious: boolean }

function findIn(label: Label, nameRe: RegExp, classRe: RegExp | null): Hit[] {
  const hits: Hit[] = []
  for (const [section, raw] of Object.entries(label.sections) as [LabelSection, string][]) {
    const text = clean(raw)
    const tryRe = (re: RegExp, needsCue: boolean) => {
      const g = new RegExp(re.source, 'gi')
      let m: RegExpExecArray | null
      let n = 0
      while ((m = g.exec(text)) && n < 3) {
        const sentence = excerpt(text, m.index, m[0].length)
        if (needsCue && !CO_USE.test(sentence)) continue
        if (NO_EFFECT.test(sentence)) continue
        if (hits.some((h) => h.text === sentence)) continue
        // the words right around the match: what this mention is actually about
        // reaches back far enough for table headings like "Interactions Associated with Increased Risk of Myopathy"
        const from = Math.max(0, m.index - 450)
        const focus = text.slice(from, m.index + m[0].length + 200)
        const referral = REFERRAL.test(sentence)
        hits.push({ section, text: sentence, focus, at: m.index - from, serious: !referral && (SERIOUS_SECTIONS.has(section) || AVOID.test(sentence) || LIFE_THREATENING.test(sentence)) })
        n++
      }
    }
    tryRe(nameRe, false)
    if (classRe && CLASS_SECTIONS.has(section)) tryRe(classRe, true)
  }
  return hits
}

const effectsOf = (texts: string[]) => {
  const all = texts.join(' ')
  return EFFECTS.filter(([re]) => re.test(all)).map(([, w]) => w)
}

const MORE = 'more of a medicine in your blood'
const LESS = 'a medicine working less well'

/** Effects named in the label near the mention, closest first (labels are tables: neighbours can be other rows). */
function effectsNear(focus: string, at: number): string[] {
  const found: [number, string][] = []
  for (const [re, word] of EFFECTS) {
    const g = new RegExp(re.source, 'gi')
    let best = Infinity
    for (const m of focus.matchAll(g)) best = Math.min(best, Math.abs((m.index ?? 0) - at))
    if (best < Infinity) found.push([best, word])
  }
  let out = found.sort((a, b) => a[0] - b[0]).map(([, w]) => w)
  if (out.includes(MORE) && out.includes(LESS)) out = out.filter((w) => w !== MORE && w !== LESS)
  return out.slice(0, 2)
}

const isTypeClass = (c: string) => !/Cytochrome|P-Glycoprotein|Transporter|Inducer|Inhibitors$/.test(c) || /Reuptake|Pump|Reductase|Enzyme|Factor Xa|Oxidase|Cyclooxygenase/.test(c)

/* ---------- the check ---------- */

export function checkInteractions(meds: CheckedMed[]): Report {
  const report: Report = { pairs: [], duplicates: [], foods: [], noLabel: [] }

  for (const m of meds) {
    if (!m.ingredients.some((i) => i.label)) report.noLabel.push(m.id)
    for (const item of ['grapefruit', 'alcohol'] as const) {
      const re = item === 'grapefruit' ? /grapefruit/i : /(?<!(benzyl|cetyl|stearyl|polyvinyl|isopropyl) )\balcohol(ic)?\b(?!-free)/i
      outer: for (const ing of m.ingredients) {
        for (const [section, raw] of Object.entries(ing.label?.sections ?? {}) as [LabelSection, string][]) {
          const text = clean(raw)
          const hit = re.exec(text)
          if (hit) {
            report.foods.push({ kind: 'food', med: m.id, item, evidence: { fromMed: m.name, section, text: excerpt(text, hit.index, hit[0].length) } })
            break outer
          }
        }
      }
    }
  }

  for (let i = 0; i < meds.length; i++) {
    for (let j = i + 1; j < meds.length; j++) {
      const A = meds[i], B = meds[j]

      // same ingredient twice (Tylenol + Tylenol PM), or two of the same type (Advil + Aleve)
      const shared = A.ingredients.filter((x) => B.ingredients.some((y) => y.rxcui === x.rxcui || y.name === x.name))
      if (shared.length) {
        report.duplicates.push({ kind: 'duplicate', a: A.id, b: B.id, severity: 'serious', what: shared.map((s) => s.name).join(', '), sameIngredient: true })
      } else {
        const aTypes = A.ingredients.flatMap((x) => x.classes).filter(isTypeClass)
        const sameType = B.ingredients.flatMap((x) => x.classes).filter(isTypeClass).find((c) => aTypes.includes(c))
        if (sameType) report.duplicates.push({ kind: 'duplicate', a: A.id, b: B.id, severity: 'caution', what: sameType, sameIngredient: false })
      }

      if (shared.length) continue

      const evidence: Evidence[] = []
      let serious = false
      for (const [X, Y] of [[A, B], [B, A]] as const) {
        const yNames = words(Y.ingredients.flatMap((y) => nameWords(y.name)))
        const yClassWords = classWords(Y.ingredients.flatMap((y) => y.classes))
        // don't let A's label talking about its own class ("NSAIDs can cause…") count as a mention of B
        const xClassWords = new Set(classWords(X.ingredients.flatMap((x) => x.classes)))
        const own = yClassWords.filter((w) => !xClassWords.has(w))
        const yClass = own.length ? words(own) : null
        for (const xi of X.ingredients) {
          if (!xi.label) continue
          for (const h of findIn(xi.label, yNames, yClass)) {
            evidence.push({ fromMed: X.name, section: h.section, text: h.text, focus: h.focus, at: h.at })
            serious ||= h.serious
          }
        }
      }
      if (evidence.length) {
        // strongest first; "see the other label" pointers last
        // a list of drug names copied from a label table says less than a sentence that explains the risk
        const listLike = (t: string) => (t.match(/,/g)?.length ?? 0) > 6 && !/\b(may|can|increase|risk|should|avoid)\b/i.test(t)
        const weight = (e: Evidence) =>
          (REFERRAL.test(e.text) ? 10 : 0) + (listLike(e.text) ? 3 : 0) - (SERIOUS_SECTIONS.has(e.section) ? 1 : 0)
        evidence.sort((x, y) => weight(x) - weight(y))
        const top = evidence.slice(0, 4)
        report.pairs.push({
          kind: 'interaction', a: A.id, b: B.id, severity: serious ? 'serious' : 'caution',
          // only effects stated right next to the mention; otherwise none (the label text still shows)
          effects:
            [...top.slice(0, 2), ...evidence.filter((e) => e.section === 'drug_interactions')]
              .map((e) => (e.focus ? effectsNear(e.focus, e.at ?? 0) : effectsOf([e.text]).slice(0, 2)))
              .find((x) => x.length) ?? [],
          evidence: top.map(({ focus: _f, at: _a, ...e }) => e),
        })
      }
    }
  }

  const rank = (s: Severity) => (s === 'serious' ? 0 : 1)
  report.pairs.sort((x, y) => rank(x.severity) - rank(y.severity))
  return report
}
