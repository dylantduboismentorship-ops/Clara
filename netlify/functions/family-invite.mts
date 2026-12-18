/**
 * The family invite link (#/join/<token>), for someone who doesn't have an account:
 *   GET  /api/family/invite?t=<token>                     → { owner, name, alerts, joined }
 *   POST /api/family/invite  { t, phone, agree: true }     → { joined: true }
 *
 * The family member enters their own mobile number and agrees to texts. Only first names are ever
 * shown, never anything about anyone's health.
 *
 * Netlify environment variables: SUPABASE_URL, SUPABASE_SECRET_KEY.
 */
import type { Config } from '@netlify/functions'
import { FamilyError, acceptInvite, describeInvite } from '../../server/family'
import { familyStore, serviceClient } from '../../server/supabaseStores'

export default async (req: Request) => {
  try {
    const store = familyStore(serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY')))
    if (req.method === 'GET') return Response.json(await describeInvite(store, new URL(req.url).searchParams.get('t')))
    const body = (await req.json().catch(() => ({}))) as { t?: unknown; phone?: unknown; agree?: unknown }
    const result = await acceptInvite(store, body.t, body)
    if (!result.already) console.log('family member joined') // no names or numbers in the log
    return Response.json(result)
  } catch (e) {
    if (e instanceof FamilyError) {
      const status = e.code === 'not_found' ? 404 : e.code === 'not_available' ? 403 : 400
      return Response.json({ error: e.code, message: e.message }, { status })
    }
    console.error('family invite failed', e)
    return Response.json({ error: 'failed', message: 'Something went wrong. Please try again in a minute.' }, { status: 500 })
  }
}

export const config: Config = {
  path: '/api/family/invite',
  method: ['GET', 'POST'],
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
