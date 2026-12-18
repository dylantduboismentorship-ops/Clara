/**
 * Runs before every Netlify build. Files uploaded through GitHub's website sometimes land one
 * folder off; this puts them where the site expects them, so nobody has to move them by hand.
 *
 * - batch-1/public/..., batch-2/public/...  →  public/...   (Clara's photo, the hero video, the dictionary)
 * - clara.ts at the top level               →  server/clara.ts
 */
import { copyFileSync, cpSync, existsSync, readdirSync } from 'node:fs'

let moved = 0
for (const dir of readdirSync('.').filter((d) => /^batch-\d+$/.test(d)).sort()) {
  if (!existsSync(`${dir}/public`)) continue
  cpSync(`${dir}/public`, 'public', { recursive: true })
  console.log(`place-uploads: ${dir}/public → public`)
  moved++
}
if (existsSync('clara.ts') && existsSync('server')) {
  copyFileSync('clara.ts', 'server/clara.ts')
  console.log('place-uploads: clara.ts → server/clara.ts')
  moved++
}
console.log(moved ? `place-uploads: put ${moved} upload(s) in place` : 'place-uploads: nothing to move')
