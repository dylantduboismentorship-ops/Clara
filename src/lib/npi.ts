/**
 * Doctor, practice and pharmacy lookup from the national NPI Registry (run by CMS).
 * Every licensed US provider and pharmacy is in it, with the practice address and phone.
 * Called through /api/npi (see netlify.toml), because the registry blocks direct browser calls.
 * Docs: https://npiregistry.cms.hhs.gov/api-page
 */

export type ProviderKind = 'doctor' | 'practice' | 'pharmacy'

export type Provider = {
  npi: string
  kind: ProviderKind
  name: string
  specialty: string
  address: string
  city: string
  state: string
  zip: string
  phone?: string
}

type Raw = {
  number: string
  enumeration_type: 'NPI-1' | 'NPI-2'
  basic: { first_name?: string; middle_name?: string; last_name?: string; credential?: string; organization_name?: string }
  other_names?: { organization_name?: string; code?: string; type?: string }[]
  addresses: { address_purpose: string; address_1: string; address_2?: string; city: string; state: string; postal_code: string; telephone_number?: string }[]
  taxonomies: { desc: string; primary: boolean }[]
}

// What people type → how the registry names the specialty
const SPECIALTIES: [RegExp, string][] = [
  [/cardio|heart/i, 'Cardiovascular Disease'],
  [/derma|skin/i, 'Dermatology'],
  [/ortho|bone|joint/i, 'Orthopaedic Surgery'],
  [/pediatric|kids|child/i, 'Pediatrics'],
  [/family|primary|pcp|general practi/i, 'Family Medicine'],
  [/internal|internist/i, 'Internal Medicine'],
  [/neuro|brain/i, 'Neurology'],
  [/oncolog|cancer/i, 'Oncology'],
  [/gastro|stomach|digest/i, 'Gastroenterology'],
  [/ob.?gyn|obstet|gynec|women/i, 'Obstetrics & Gynecology'],
  [/ophthalm|eye doctor|eye surg/i, 'Ophthalmology'],
  [/optometr|eye exam|glasses/i, 'Optometrist'],
  [/urolog/i, 'Urology'],
  [/psychiatr/i, 'Psychiatry'],
  [/psycholog|therapist|counsel/i, 'Psychologist'],
  [/endocrin|diabet|thyroid/i, 'Endocrinology'],
  [/pulmon|lung/i, 'Pulmonary Disease'],
  [/rheumat/i, 'Rheumatology'],
  [/\bent\b|ear.*nose|otolaryng/i, 'Otolaryngology'],
  [/podiat|foot/i, 'Podiatrist'],
  [/dentist|dental/i, 'Dentist'],
  [/physical therap|\bpt\b/i, 'Physical Therapist'],
  [/chiropract/i, 'Chiropractor'],
  [/nephrolog|kidney/i, 'Nephrology'],
  [/allerg/i, 'Allergy & Immunology'],
  [/geriatr|senior/i, 'Geriatric Medicine'],
]

const KEEP_UPPER = new Set(['LLC', 'PLLC', 'PA', 'PC', 'MD', 'DO', 'DDS', 'DMD', 'NP', 'PT', 'CVS', 'USF', 'UF', 'ENT', 'II', 'III', 'IV', 'OB', 'GYN', 'HCA', 'BMC'])
// street words read better as "Blvd", "St", "Ste"
const STREET = new Set(['ST', 'STE', 'DR', 'BLVD', 'HWY', 'PKWY', 'CT', 'LN', 'RD', 'PL', 'CIR', 'SQ', 'TPKE', 'BLDG', 'FL', 'RM', 'TRL', 'XING', 'PLZ', 'CTR'])
const nice = (s = '') =>
  s
    .toLowerCase()
    .replace(/[a-z0-9'.]+/g, (w) => {
      const bare = w.replace(/\./g, '').toUpperCase()
      if (STREET.has(bare)) return bare[0] + bare.slice(1).toLowerCase()
      if (KEEP_UPPER.has(bare) || (bare.length <= 4 && !/[AEIOUY]/.test(bare))) return w.toUpperCase()
      return w[0].toUpperCase() + w.slice(1)
    })
    .replace(/\s+/g, ' ')
    .trim()

function parse(r: Raw): Provider {
  const loc = r.addresses.find((a) => a.address_purpose === 'LOCATION') ?? r.addresses[0]
  const tax = r.taxonomies.find((t) => t.primary) ?? r.taxonomies[0]
  const specialty = tax?.desc ?? ''
  let name: string
  if (r.enumeration_type === 'NPI-1') {
    const b = r.basic
    const middle = b.middle_name ? ` ${b.middle_name[0]}.` : ''
    name = `${nice(b.first_name)}${middle} ${nice(b.last_name)}${b.credential ? `, ${b.credential.replace(/\s/g, '')}` : ''}`
  } else {
    const dba = r.other_names?.find((o) => o.code === '3' || /doing business/i.test(o.type ?? ''))?.organization_name
    name = nice(dba || r.basic.organization_name)
  }
  return {
    npi: r.number,
    kind: /pharmac/i.test(specialty) ? 'pharmacy' : r.enumeration_type === 'NPI-1' ? 'doctor' : 'practice',
    name,
    specialty: specialty.replace(/^Pharmacy, /, '').replace(/^Internal Medicine, /, ''),
    address: nice([loc.address_1, loc.address_2].filter(Boolean).join(', ')),
    city: nice(loc.city),
    state: loc.state,
    zip: loc.postal_code.slice(0, 5),
    phone: loc.telephone_number,
  }
}

type Where = { params: Record<string, string>; zip?: string; city?: string; state?: string }

/** "33606", "Tampa, FL", "Tampa FL" or "FL" */
function parseWhere(input: string): Where {
  const s = input.trim()
  const zip = s.match(/^\d{5}/)?.[0]
  if (zip) return { params: { postal_code: zip.slice(0, 3) + '*' }, zip }
  const cs = s.match(/^(.+?)[,\s]+([A-Za-z]{2})$/)
  if (cs) return { params: { city: cs[1].trim(), state: cs[2].toUpperCase() }, city: cs[1].trim(), state: cs[2].toUpperCase() }
  if (/^[A-Za-z]{2}$/.test(s)) return { params: { state: s.toUpperCase() }, state: s.toUpperCase() }
  if (s) return { params: { city: s }, city: s }
  return { params: {} }
}

async function query(params: Record<string, string>): Promise<Raw[]> {
  const qs = new URLSearchParams({ version: '2.1', limit: '60', ...params })
  const res = await fetch(`/api/npi?${qs}`)
  if (!res.ok) throw new Error(`Lookup failed (${res.status})`)
  const data = await res.json()
  return data.results ?? []
}

export async function searchProviders(term: string, where: string, mode: 'doctor' | 'pharmacy'): Promise<Provider[]> {
  const w = parseWhere(where)
  const t = term.trim().replace(/^dr\.?\s+/i, '').replace(/[^\w\s&'-]/g, ' ').trim()
  const jobs: Promise<Raw[]>[] = []

  if (mode === 'pharmacy') {
    jobs.push(query({ ...w.params, enumeration_type: 'NPI-2', taxonomy_description: 'pharmacy', ...(t.length >= 2 ? { organization_name: `${t}*` } : {}) }))
  } else {
    const specialty = SPECIALTIES.find(([re]) => re.test(t))?.[1]
    if (specialty) {
      jobs.push(query({ ...w.params, taxonomy_description: specialty }))
    } else if (t.length >= 2) {
      const words = t.split(/\s+/)
      const last = words[words.length - 1]
      jobs.push(query({ ...w.params, enumeration_type: 'NPI-1', last_name: `${last}*`, ...(words.length > 1 && words[0].length >= 2 ? { first_name: `${words[0]}*` } : {}) }))
      jobs.push(query({ ...w.params, enumeration_type: 'NPI-2', organization_name: `${t}*` }))
    }
  }
  if (!jobs.length) return []

  const raw = (await Promise.all(jobs)).flat()
  const seen = new Set<string>()
  let list = raw.map(parse).filter((p) => (seen.has(p.npi) ? false : (seen.add(p.npi), true)))

  // the registry also matches mailing addresses: keep only places that are actually there
  if (w.zip) list = list.filter((p) => p.zip.slice(0, 3) === w.zip!.slice(0, 3))
  if (w.state) list = list.filter((p) => p.state === w.state)
  if (w.city) list = list.filter((p) => p.city.toLowerCase() === w.city!.toLowerCase())
  list = mode === 'pharmacy' ? list.filter((p) => p.kind === 'pharmacy') : list.filter((p) => p.kind !== 'pharmacy')

  // closest first (by ZIP), people with a name match before everything else
  const zipNum = w.zip ? Number(w.zip) : null
  const lower = t.toLowerCase()
  list.sort((a, b) => {
    const am = a.name.toLowerCase().includes(lower) ? 0 : 1
    const bm = b.name.toLowerCase().includes(lower) ? 0 : 1
    if (am !== bm && lower) return am - bm
    if (zipNum != null) return Math.abs(Number(a.zip) - zipNum) - Math.abs(Number(b.zip) - zipNum)
    return a.name.localeCompare(b.name)
  })
  return list.slice(0, 25)
}

export const formatPhone = (p?: string) => {
  const d = (p ?? '').replace(/\D/g, '')
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p ?? ''
}
