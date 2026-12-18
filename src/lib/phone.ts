/** US mobile numbers → +1XXXXXXXXXX. Returns null if it isn't a usable number. (Shared by the site and the server.) */
export function toE164(input: string): string | null {
  const d = input.replace(/\D/g, '')
  if (d.length === 10) return `+1${d}`
  if (d.length === 11 && d.startsWith('1')) return `+${d}`
  return null
}

/** +18135550123 → (813) 555-0123 */
export function prettyPhone(e164: string): string {
  const d = e164.replace(/\D/g, '').slice(-10)
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : e164
}
