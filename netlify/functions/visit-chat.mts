/**
 * POST /api/visits/chat  { visitId, message }   (signed-in person's session token in Authorization)
 *
 * The debrief: the person talks with Clara about a visit they recorded. Clara's reply streams
 * back as plain text while it's written, and both sides are saved to the visit.
 *
 * Netlify environment variables: ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SECRET_KEY
 */
import type { Config } from '@netlify/functions'
import { chatTurn } from '../../server/debrief'
import { serviceClient, userFrom } from '../../server/supabaseStores'
import { claudeClient } from '../../server/ai'

export default async (req: Request) => {
  const db = serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY'))
  const userId = await userFrom(req, db)
  if (!userId) return Response.json({ error: 'Please sign in again.' }, { status: 401 })

  const { visitId, message } = (await req.json().catch(() => ({}))) as { visitId?: string; message?: string }
  const text = message?.trim()
  if (!visitId || !text) return Response.json({ error: 'Missing message.' }, { status: 400 })
  if (text.length > 4000) return Response.json({ error: 'That message is too long.' }, { status: 400 })

  const result = await chatTurn(db, claudeClient(Netlify.env.get('ANTHROPIC_API_KEY')), userId, visitId, text)
  if ('error' in result) return Response.json({ error: result.error }, { status: result.status })
  return new Response(result.stream, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
}

export const config: Config = {
  path: '/api/visits/chat',
  method: 'POST',
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
