/**
 * POST /api/visits/process  { id }   (signed-in person's session token in Authorization)
 *
 * Runs in the background (up to 15 minutes): transcribes the recorded visit with AssemblyAI,
 * writes the recap with Claude, then deletes the audio. The browser watches the visit's
 * status in the database.
 *
 * Netlify environment variables: ANTHROPIC_API_KEY, ASSEMBLYAI_API_KEY, SUPABASE_URL, SUPABASE_SECRET_KEY
 */
import type { Config } from '@netlify/functions'
import { claudeClient } from '../../server/ai'
import { processVisit } from '../../server/visits'
import { serviceClient, userFrom, visitStore } from '../../server/supabaseStores'

export default async (req: Request) => {
  const db = serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY'))
  const userId = await userFrom(req, db)
  if (!userId) {
    console.warn('process-visit: no signed-in person')
    return
  }
  const { id } = (await req.json().catch(() => ({}))) as { id?: string }
  if (!id) return
  const claude = () => claudeClient(Netlify.env.get('ANTHROPIC_API_KEY'))
  const result = await processVisit(visitStore(db), claude, Netlify.env.get('ASSEMBLYAI_API_KEY'), id, userId)
  console.log('process-visit', id, result)
}

export const config: Config = {
  path: '/api/visits/process',
  method: 'POST',
  background: true,
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
