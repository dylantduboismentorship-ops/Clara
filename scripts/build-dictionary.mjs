#!/usr/bin/env node
/**
 * Builds Clara's medical dictionary from free, reusable U.S. government sources:
 *
 *   1. MedlinePlus health topics (NLM)       public domain        plain language
 *   2. NCI Dictionary of Cancer Terms         public domain        plain language, pronunciations
 *   3. MedlinePlus Genetics conditions (NLM)  public domain        plain language
 *   4. NCI Dictionary of Genetics Terms       public domain
 *   5. MeSH, Medical Subject Headings (NLM)   free, credit NLM     technical
 *   6. NCI Thesaurus                          CC BY 4.0            technical
 *
 * Not used, on purpose: the MedlinePlus encyclopedia and drug pages (licensed from A.D.A.M. and
 * ASHP), commercial dictionaries (Stedman's, Dorland's, Merriam-Webster), Wikipedia (share-alike).
 *
 * Usage:  node scripts/build-dictionary.mjs        (downloads into .cache/dictionary on first run)
 * Output: public/dictionary/index-<letter>.json  search names → entry ids
 *         public/dictionary/entries-<n>.json     the definitions, in BUCKETS files
 *         public/dictionary/meta.json            counts, sources, build date
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CACHE = join(ROOT, '.cache/dictionary')
const OUT = join(ROOT, 'public/dictionary')
export const BUCKETS = 32

/* ---------------- text helpers ---------------- */

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', deg: '°', micro: 'µ', reg: '®', trade: '™', copy: '©' }
export const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)

/** HTML → plain text with paragraph breaks and "• " bullets. Nothing from the sources is rendered as HTML. */
export function htmlToText(html) {
  return decode(
    decode(html) // some sources escape their HTML once
      .replace(/<\s*(br|\/p|\/div|\/h\d)\s*\/?>/gi, '\n\n')
      .replace(/<\s*li[^>]*>/gi, '\n• ')
      .replace(/<\s*\/(ul|ol)\s*>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n• *\n/g, '\n')
    .trim()
}

/** Search key: lowercase, no accents, letters and digits only. */
export const norm = (s) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** MeSH writes "Infarction, Myocardial"; people type "myocardial infarction". */
export const uninvert = (s) => {
  const parts = s.split(', ')
  return parts.length === 2 && !/\d/.test(parts[1]) && parts[1].split(' ').length <= 3 ? `${parts[1]} ${parts[0]}` : s
}

/** Title-case terms that arrive in lowercase (NCI), but leave real names and acronyms alone. */
const display = (s) => (s === s.toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/* ---------------- sources ---------------- */

async function download(file, url) {
  const path = join(CACHE, file)
  if (existsSync(path)) return path
  console.log(`  downloading ${url}`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} → ${res.status}`)
  writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  return path
}

async function medlinePlusTopics() {
  const page = await (await fetch('https://medlineplus.gov/xml.html')).text()
  const zipUrl = page.match(/https:\/\/medlineplus\.gov\/xml\/mplus_topics_compressed_[\d-]+\.zip/)?.[0]
  if (!zipUrl) throw new Error('MedlinePlus XML link not found')
  const zip = await download('mplus_topics.zip', zipUrl)
  const xmlName = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n')[0]
  if (!existsSync(join(CACHE, xmlName))) execFileSync('unzip', ['-o', '-q', zip, '-d', CACHE])
  const xml = readFileSync(join(CACHE, xmlName), 'utf8')

  const out = []
  for (const m of xml.matchAll(/<health-topic ([^>]*)>([\s\S]*?)<\/health-topic>/g)) {
    const attr = Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], decode(a[2])]))
    if (attr.language !== 'English') continue
    const body = m[2]
    const summary = body.match(/<full-summary>([\s\S]*?)<\/full-summary>/)?.[1]
    if (!summary) continue
    const aka = [...body.matchAll(/<also-called>([\s\S]*?)<\/also-called>/g), ...body.matchAll(/<see-reference>([\s\S]*?)<\/see-reference>/g)].map((x) => decode(x[1]).trim())
    out.push({ src: 'mp', name: attr.title, aka, text: htmlToText(summary), url: attr.url })
  }
  return out
}

async function nciGlossary(dictionary, audience, src) {
  const file = `nci_${src}.json`
  const path = join(CACHE, file)
  if (!existsSync(path)) {
    const url = `https://webapis.cancer.gov/glossary/v1/Terms/${dictionary}/${audience}/en?size=10000&from=0`
    await download(file, url)
  }
  const { results } = JSON.parse(readFileSync(path, 'utf8'))
  return results
    .filter((r) => r.definition?.text)
    .map((r) => ({
      src,
      name: display(decode(r.termName)),
      aka: [...r.definition.text.matchAll(/Also called ([^.]+)\./g)].flatMap((x) => x[1].split(/,\s*(?:and\s+)?|\s+and\s+/)).map((s) => s.trim()).filter(Boolean),
      text: htmlToText(r.definition.html || r.definition.text),
      url:
        dictionary === 'Genetics'
          ? `https://www.cancer.gov/publications/dictionaries/genetics-dictionary/def/${r.prettyUrlName}`
          : `https://www.cancer.gov/publications/dictionaries/cancer-terms/def/${r.prettyUrlName}`,
      say: r.pronunciation?.key || undefined,
      audio: r.pronunciation?.audio || undefined,
    }))
}

async function medlinePlusGenetics() {
  const path = join(CACHE, 'ghr.xml')
  if (!existsSync(path)) await download('ghr.xml', 'https://medlineplus.gov/download/ghr-summaries.xml')
  const xml = readFileSync(path, 'utf8')
  const out = []
  for (const m of xml.matchAll(/<health-condition-summary[^>]*>([\s\S]*?)<\/health-condition-summary>/g)) {
    const b = m[1]
    const name = decode(b.match(/<name>([\s\S]*?)<\/name>/)?.[1] ?? '').trim()
    const url = b.match(/<ghr-page>([\s\S]*?)<\/ghr-page>/)?.[1]?.trim()
    const desc = b.match(/<text-role>description<\/text-role>\s*<html>([\s\S]*?)<\/html>\s*<\/text>/)?.[1]
    if (!name || !desc) continue
    // first two paragraphs: the plain description, not the full clinical write-up
    const paras = htmlToText(desc).split('\n\n').slice(0, 2).join('\n\n')
    const aka = [...b.matchAll(/<synonym>([\s\S]*?)<\/synonym>/g)].map((x) => decode(x[1]).trim())
    out.push({ src: 'gen', name: display(name), aka, text: paras, url })
  }
  return out
}

// MeSH tree branches people look up. Leaves out V (publication types), Z (places),
// I–L (social sciences, technology, humanities, information science).
const MESH_KEEP = /^[ABCDEFGMN]/

async function mesh() {
  const year = new Date().getFullYear()
  let path
  for (const y of [year + 1, year, year - 1]) {
    const file = `desc${y}`
    if (existsSync(join(CACHE, file))) { path = join(CACHE, file); break }
    const head = await fetch(`https://nlmpubs.nlm.nih.gov/projects/mesh/MESH_FILES/xmlmesh/desc${y}.gz`, { method: 'HEAD' })
    if (head.ok && head.headers.get('content-type') !== 'text/html') {
      const gz = await download(`${file}.gz`, `https://nlmpubs.nlm.nih.gov/projects/mesh/MESH_FILES/xmlmesh/desc${y}.gz`)
      execFileSync('gunzip', ['-f', gz], { stdio: 'ignore' })
      path = join(CACHE, file)
      break
    }
  }
  if (!path) throw new Error('MeSH descriptor file not found')

  const out = []
  let buf = ''
  const lines = createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity })
  for await (const raw of lines) {
    const line = raw.trim()
    if (line.startsWith('<DescriptorRecord ')) buf = ''
    buf += line + '\n'
    if (!line.startsWith('</DescriptorRecord>')) continue
    const trees = [...buf.matchAll(/<TreeNumber>([^<]+)<\/TreeNumber>/g)].map((x) => x[1])
    if (!trees.some((t) => MESH_KEEP.test(t))) continue
    const ui = buf.match(/<DescriptorUI>([^<]+)</)?.[1]
    const name = decode(buf.match(/<DescriptorName>\s*<String>([^<]+)</)?.[1] ?? '')
    const pref = buf.match(/<Concept PreferredConceptYN="Y">[\s\S]*?<\/Concept>/)?.[0] ?? ''
    const note = pref.match(/<ScopeNote>([\s\S]*?)<\/ScopeNote>/)?.[1]
    if (!name || !note) continue
    const aka = [...buf.matchAll(/<Term ([^>]*)>\s*<TermUI>[^<]+<\/TermUI>\s*<String>([^<]+)<\/String>/g)]
      .filter((x) => !x[1].includes('IsPermutedTermYN="Y"'))
      .map((x) => uninvert(decode(x[2])))
    out.push({ src: 'mesh', name: uninvert(name), aka, text: htmlToText(note), url: `https://meshb.nlm.nih.gov/record/ui?ui=${ui}`, drug: trees.every((t) => t.startsWith('D')) })
  }
  return out
}

const NCIT_KEEP = new Set([
  'Disease or Syndrome', 'Neoplastic Process', 'Sign or Symptom', 'Finding', 'Pathologic Function', 'Injury or Poisoning',
  'Mental or Behavioral Dysfunction', 'Congenital Abnormality', 'Anatomical Abnormality', 'Acquired Abnormality',
  'Laboratory Procedure', 'Laboratory or Test Result', 'Diagnostic Procedure', 'Therapeutic or Preventive Procedure',
  'Health Care Activity', 'Body Part, Organ, or Organ Component', 'Anatomical Structure', 'Body Location or Region',
  'Body Space or Junction', 'Body System', 'Tissue', 'Cell', 'Body Substance', 'Physiologic Function',
  'Organ or Tissue Function', 'Organism Function', 'Mental Process', 'Medical Device', 'Drug Delivery Device',
  'Biomedical Occupation or Discipline', 'Professional or Occupational Group', 'Pharmacologic Substance', 'Antibiotic',
  'Vitamin', 'Hormone', 'Bacterium', 'Virus', 'Fungus', 'Clinical Attribute', 'Immunologic Factor',
])
// research-form values, staging codes and trial wording that no patient types in
const NCIT_SKIP_NAME = /AJCC|CTCAE|\bv\d|\bGrade [0-9]|Stage [0IV]+[A-C]?\d?\b|\(.*\)|\bQuestionnaire\b|\bForm\b|\bScore\b.*\d|\b(Not|Unknown|Other|Negative|Positive)$|-\w+-|\d{3,}|\/|;|:/

async function ncit() {
  const txt = join(CACHE, 'Thesaurus.txt')
  if (!existsSync(txt)) {
    const zip = await download('ncit.zip', 'https://evs.nci.nih.gov/ftp1/NCI_Thesaurus/Thesaurus.FLAT.zip')
    execFileSync('unzip', ['-o', '-q', zip, '-d', CACHE])
  }
  const out = []
  const lines = createInterface({ input: createReadStream(txt, 'utf8'), crlfDelay: Infinity })
  for await (const line of lines) {
    const [code, , , syns, def, displayName, status, types] = line.split('\t')
    if (!def || (status && /Retired|Obsolete/.test(status))) continue
    const typeList = types?.split('|') ?? []
    const all = syns.split('|')
    const name = displayName || all[0]
    // measurements (ejection fraction, BMI…) only when the name is short and plain
    const measure = typeList.includes('Quantitative Concept') && /^[A-Za-z][A-Za-z -]{2,40}$/.test(name) && name.split(' ').length <= 4
    if (!measure && !typeList.some((t) => NCIT_KEEP.has(t))) continue
    if (!name || name.length > 60 || NCIT_SKIP_NAME.test(name)) continue
    if (/^(A|An|The) (finding|term|value|response|answer|category|indication) /i.test(def)) continue // form answer values
    out.push({ src: 'ncit', name, aka: all.filter((s) => s.length <= 60 && s !== s.toUpperCase()), text: decode(def).trim(), url: `https://evsexplore.semantics.cancer.gov/evsexplore/concept/ncit/${code}` })
  }
  return out
}

/* ---------------- merge ---------------- */

// lower is plainer; shown first
const TIER = { mp: 0, nci: 1, gen: 1, ncig: 2, mesh: 3, ncit: 4 }

export function merge(records) {
  const byKey = new Map() // normalized name → entry
  for (const r of records) {
    const key = norm(r.name)
    if (!key || key.length < 2) continue
    let e = byKey.get(key)
    if (!e) {
      e = { name: r.name, aka: new Map(), defs: [], tier: 9, say: undefined, audio: undefined, drug: true }
      byKey.set(key, e)
    }
    // the plainest source also decides how the headword is written
    if (TIER[r.src] < e.tier) {
      e.tier = TIER[r.src]
      e.name = r.name
    }
    if (r.say && !e.say) { e.say = r.say; e.audio = r.audio }
    if (!r.drug) e.drug = false
    if (!e.defs.some((d) => norm(d.text) === norm(r.text))) e.defs.push({ src: r.src, text: r.text, url: r.url })
    for (const a of r.aka) {
      const k = norm(a)
      if (k && k !== key && k.length >= 2 && a.length <= 80) e.aka.set(k, e.aka.get(k) ?? a)
    }
  }

  const entries = [...byKey.entries()]
    .map(([key, e]) => ({ key, ...e, defs: e.defs.sort((a, b) => TIER[a.src] - TIER[b.src]) }))
    .sort((a, b) => a.key.localeCompare(b.key))
  entries.forEach((e, i) => (e.id = i))
  return entries
}

/** Search rows: [shown name, entry id, rank]. Rank: 0 plain-language headword … higher = less likely what they want. */
export function searchRows(entries) {
  const rows = new Map() // `${aliasKey}|${id}` → row
  for (const e of entries) {
    const base = e.tier + (e.drug ? 2 : 0)
    rows.set(`${e.key}|${e.id}`, [e.name, e.id, base])
    for (const [k, a] of e.aka) {
      if (/^[A-Z0-9-]{2,5}$/.test(a) && e.tier > 2) continue // stray technical abbreviations
      const id = `${k}|${e.id}`
      if (!rows.has(id)) rows.set(id, [a, e.id, base + 5])
    }
  }
  return [...rows.entries()].map(([k, row]) => ({ key: k.split('|')[0], row }))
}

export const letterOf = (key) => (/^[a-z]/.test(key) ? key[0] : '0')

/* ---------------- main ---------------- */

async function main() {
  mkdirSync(CACHE, { recursive: true })
  console.log('Reading sources…')
  const sources = await Promise.all([
    medlinePlusTopics(),
    nciGlossary('Cancer.gov', 'Patient', 'nci'),
    medlinePlusGenetics(),
    nciGlossary('Genetics', 'HealthProfessional', 'ncig'),
    mesh(),
    ncit(),
  ])
  const names = ['MedlinePlus', 'NCI cancer terms', 'MedlinePlus Genetics', 'NCI genetics terms', 'MeSH', 'NCI Thesaurus']
  sources.forEach((s, i) => console.log(`  ${names[i]}: ${s.length.toLocaleString()}`))

  const entries = merge(sources.flat())
  const rows = searchRows(entries)
  console.log(`Merged: ${entries.length.toLocaleString()} terms, ${rows.length.toLocaleString()} searchable names`)

  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(OUT, { recursive: true })

  const SRC_CODE = { mp: 0, nci: 1, gen: 2, ncig: 3, mesh: 4, ncit: 5 }
  const buckets = Array.from({ length: BUCKETS }, () => ({}))
  for (const e of entries) {
    buckets[e.id % BUCKETS][e.id] = {
      n: e.name,
      a: [...e.aka.values()].filter((a) => norm(a) !== e.key).slice(0, 8),
      d: e.defs.slice(0, 3).map((d) => [SRC_CODE[d.src], d.text.length > 3000 ? d.text.slice(0, 3000).replace(/\s\S*$/, '…') : d.text, d.url]),
      ...(e.say && { s: e.say }),
      ...(e.audio && { au: e.audio }),
    }
  }
  buckets.forEach((b, i) => writeFileSync(join(OUT, `entries-${i}.json`), JSON.stringify(b)))

  const letters = {}
  for (const { key, row } of rows) (letters[letterOf(key)] ??= []).push(row)
  for (const [l, list] of Object.entries(letters)) {
    list.sort((a, b) => a[2] - b[2] || a[0].length - b[0].length)
    writeFileSync(join(OUT, `index-${l}.json`), JSON.stringify(list))
  }

  writeFileSync(
    join(OUT, 'meta.json'),
    JSON.stringify({ terms: entries.length, names: rows.length, built: new Date().toISOString().slice(0, 10), buckets: BUCKETS, letters: Object.keys(letters).sort() }),
  )
  console.log(`Wrote ${BUCKETS} entry files + ${Object.keys(letters).length} index files to public/dictionary`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
