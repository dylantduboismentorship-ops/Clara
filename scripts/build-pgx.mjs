#!/usr/bin/env node
/**
 * Gene–medicine pairs from CPIC (Clinical Pharmacogenetics Implementation Consortium),
 * the group that writes the clinical guidelines for using genetic test results to choose
 * and dose medicines. CPIC data is free to reuse (CC0).
 *
 * Keeps only levels A and B: pairs where CPIC says a genetic result should change the
 * prescription. Output: src/content/pgx.json, keyed by RxNorm ingredient id.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/content/pgx.json', import.meta.url))
const res = await fetch('https://api.cpicpgx.org/v1/pair_view?select=drugid,drugname,genesymbol,cpiclevel,pgxtesting,guidelineurl')
if (!res.ok) throw new Error(`CPIC API ${res.status}`)
const pairs = await res.json()

const out = {}
for (const p of pairs) {
  if (!/^(A|A\/B|B)$/.test(p.cpiclevel) || !p.drugid?.startsWith('RxNorm:')) continue
  const rxcui = p.drugid.slice('RxNorm:'.length)
  const d = (out[rxcui] ??= { drug: p.drugname, genes: [], url: p.guidelineurl ?? undefined })
  if (!d.genes.some((g) => g.gene === p.genesymbol)) {
    d.genes.push({ gene: p.genesymbol, level: p.cpiclevel, ...(p.pgxtesting && { fdaLabel: p.pgxtesting }) })
  }
  d.url ??= p.guidelineurl ?? undefined
}

const sorted = Object.fromEntries(Object.entries(out).sort((a, b) => a[1].drug.localeCompare(b[1].drug)))
writeFileSync(OUT, JSON.stringify({ source: 'CPIC (cpicpgx.org), CC0', built: new Date().toISOString().slice(0, 10), drugs: sorted }, null, 1) + '\n')
console.log(`${Object.keys(sorted).length} medicines with gene guidance → src/content/pgx.json`)
