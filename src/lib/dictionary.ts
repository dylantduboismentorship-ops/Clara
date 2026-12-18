/**
 * The medical dictionary on the site. Built by scripts/build-dictionary.mjs into
 * public/dictionary: one search list per first letter, and the definitions spread over
 * a few files, so a lookup downloads only what it needs.
 */

export type Row = [name: string, id: number, rank: number]

export type Source = { name: string; license: string; home: string }

export const SOURCES: Source[] = [
  { name: 'MedlinePlus', license: 'National Library of Medicine, public domain', home: 'https://medlineplus.gov' },
  { name: 'NCI Dictionary of Cancer Terms', license: 'National Cancer Institute, public domain', home: 'https://www.cancer.gov/publications/dictionaries/cancer-terms' },
  { name: 'MedlinePlus Genetics', license: 'National Library of Medicine, public domain', home: 'https://medlineplus.gov/genetics/' },
  { name: 'NCI Dictionary of Genetics Terms', license: 'National Cancer Institute, public domain', home: 'https://www.cancer.gov/publications/dictionaries/genetics-dictionary' },
  { name: 'MeSH', license: 'Courtesy of the U.S. National Library of Medicine', home: 'https://www.nlm.nih.gov/mesh/' },
  { name: 'NCI Thesaurus', license: 'National Cancer Institute, CC BY 4.0', home: 'https://ncit.nci.nih.gov' },
]

export type Definition = { source: Source; text: string; url?: string }

export type Entry = {
  id: number
  name: string
  alsoCalled: string[]
  definitions: Definition[]
  say?: string // pronunciation, e.g. (HY-per-TEN-shun)
  audio?: string
}

type RawEntry = { n: string; a: string[]; d: [number, string, string?][]; s?: string; au?: string }

export const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const letterOf = (key: string) => (/^[a-z]/.test(key) ? key[0] : '0')
const BUCKETS = 32
const BASE = '/dictionary'

/* ---------- loading (cached) ---------- */

type Indexed = { rows: Row[]; keys: string[] }
const indexes = new Map<string, Promise<Indexed>>()
const buckets = new Map<number, Promise<Record<string, RawEntry>>>()

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Couldn't load the dictionary (${res.status})`)
  return res.json() as Promise<T>
}

function loadIndex(letter: string): Promise<Indexed> {
  let p = indexes.get(letter)
  if (!p) {
    p = getJson<Row[]>(`${BASE}/index-${letter}.json`)
      .then((rows) => ({ rows, keys: rows.map((r) => norm(r[0])) }))
      .catch((e) => {
        indexes.delete(letter)
        throw e
      })
    indexes.set(letter, p)
  }
  return p
}

export async function getEntry(id: number): Promise<Entry | null> {
  const b = id % BUCKETS
  let p = buckets.get(b)
  if (!p) {
    p = getJson<Record<string, RawEntry>>(`${BASE}/entries-${b}.json`).catch((e) => {
      buckets.delete(b)
      throw e
    })
    buckets.set(b, p)
  }
  const raw = (await p)[id]
  if (!raw) return null
  return {
    id,
    name: raw.n,
    alsoCalled: raw.a,
    definitions: raw.d.map(([s, text, url]) => ({ source: SOURCES[s], text, url })),
    say: raw.s,
    audio: raw.au,
  }
}

/* ---------- search ---------- */

export type Hit = { name: string; id: number; match: 'exact' | 'starts' | 'word' | 'close' }

/** Damerau-free edit distance, stopping early past `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/**
 * Ranks: the exact word, then words that start with it, then terms with a word that
 * starts with it, then close spellings ("diabetis" → diabetes). Within each, plain-language
 * sources and shorter names first. One result per term.
 */
export function rankRows(rows: Row[], keys: string[], query: string, max = 12): Hit[] {
  const q = norm(query)
  if (!q) return []
  const buckets: Hit[][] = [[], [], [], []]
  const seen = new Set<number>()
  // rows arrive sorted by rank, then name length (scripts/build-dictionary.mjs)
  for (let i = 0; i < rows.length; i++) {
    const k = keys[i]
    const [name, id] = rows[i]
    let tier = -1
    if (k === q) tier = 0
    else if (k.startsWith(q)) tier = 1
    else if (q.length >= 3 && k.includes(` ${q}`)) tier = 2
    if (tier >= 0) buckets[tier].push({ name, id, match: (['exact', 'starts', 'word'] as const)[tier] })
  }
  let hits = buckets.flat()
  if (hits.length < 5 && q.length >= 4) {
    const maxEdits = q.length >= 8 ? 2 : 1
    for (let i = 0; i < rows.length; i++) {
      const k = keys[i]
      if (Math.abs(k.length - q.length) > maxEdits) continue
      if (editDistance(q, k, maxEdits) <= maxEdits) buckets[3].push({ name: rows[i][0], id: rows[i][1], match: 'close' })
      if (buckets[3].length >= max) break
    }
    hits = buckets.flat()
  }
  const out: Hit[] = []
  const names = new Set<string>()
  for (const h of hits) {
    // one row per term, and one per name (the same word can be a term in one source and an alias in another)
    const n = norm(h.name)
    if (seen.has(h.id) || names.has(n)) continue
    seen.add(h.id)
    names.add(n)
    out.push(h)
    if (out.length >= max) break
  }
  return out
}

export async function search(query: string, max = 12): Promise<Hit[]> {
  const q = norm(query)
  if (!q) return []
  const { rows, keys } = await loadIndex(letterOf(q))
  return rankRows(rows, keys, q, max)
}

export type Meta = { terms: number; names: number; built: string }
let meta: Promise<Meta> | null = null
export const loadMeta = () => (meta ??= getJson<Meta>(`${BASE}/meta.json`))
