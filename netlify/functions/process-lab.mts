/**
 * POST /api/labs/process  { id }   (signed-in person's session token in Authorization)
 *
 * Runs in the background (up to 15 minutes): the browser gets "202 Accepted" right away and
 * watches the report's status in the database until it's "ready" or "failed".
 *
 * Netlify environment variables: ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SECRET_KEY
 */
import type { Config } from '@netlify/functions'
import { claudeClient } from '../../server/ai'
import { processLab } from '../../server/labs'
import { labStore, serviceClient, userFrom } from '../../server/supabaseStores'

export default async (req: Request) => {
  const db = serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY'))
  const userId = await userFrom(req, db)
  if (!userId) {
    console.warn('process-lab: no signed-in person')
    return
  }
  const { id } = (await req.json().catch(() => ({}))) as { id?: string }
  if (!id) return
  const claude = () => claudeClient(Netlify.env.get('ANTHROPIC_API_KEY'))
  const result = await processLab(labStore(db), claude, id, userId)
  console.log('process-lab', id, result)
}

export const config: Config = {
  path: '/api/labs/process',
  method: 'POST',
  background: true,
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
