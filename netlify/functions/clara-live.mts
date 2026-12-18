/**
 * POST /api/clara/live  → { token } for one live video session with Clara (Simli)
 *
 * Signed-in people only: live video is billed by the minute.
 *
 * The same address with { failed } in the body is the browser saying her face didn't come up,
 * and why: it's written to the function log (no new session is made).
 *
 * Netlify environment variables: SIMLI_API_KEY, SIMLI_FACE_ID, SUPABASE_URL, SUPABASE_SECRET_KEY
 */
import type { Config } from '@netlify/functions'
import { ClaraError, avatarToken } from '../../server/clara'
import { serviceClient, userFrom } from '../../server/supabaseStores'

export default async (req: Request) => {
  try {
    const db = serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY'))
    if (!(await userFrom(req, db))) return Response.json({ error: 'signed_out' }, { status: 401 })
    const sent = (await req.json().catch(() => null)) as { failed?: unknown; steps?: unknown; browser?: unknown } | null
    if (sent && sent.failed) {
      const clip = (x: unknown, n: number) => String(x ?? '').slice(0, n)
      const steps = Array.isArray(sent.steps) ? sent.steps.slice(-8).map((s) => clip(s, 120)).join(' > ') : ''
      console.warn(`clara live client failed: ${clip(sent.failed, 300)} | steps: ${steps || 'none'} | ${clip(sent.browser, 200)}`)
      return new Response(null, { status: 204 })
    }
    const token = await avatarToken(fetch, { apiKey: Netlify.env.get('SIMLI_API_KEY'), faceId: Netlify.env.get('SIMLI_FACE_ID') })
    return Response.json({ token }, { headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    if (e instanceof ClaraError && e.code === 'not_ready') return Response.json({ error: 'not_ready' }, { status: 503 })
    console.error('clara live failed', e)
    return Response.json({ error: 'failed' }, { status: 502 })
  }
}

export const config: Config = {
  path: '/api/clara/live',
  method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
