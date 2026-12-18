/**
 * POST /api/account/delete  { confirm: 'DELETE' }  → { deleted: true, files, billing }
 *
 * Permanently deletes the signed-in person's account and everything stored in it (see
 * server/account.ts for exactly what, and in what order). Needs their session token.
 *
 * Netlify environment variables: SUPABASE_URL, SUPABASE_SECRET_KEY, and STRIPE_SECRET_KEY once
 * billing is on (someone who has paid can't be deleted without it, so they're never charged again).
 */
import type { Config } from '@netlify/functions'
import Stripe from 'stripe'
import { AccountError, deleteAccount } from '../../server/account'
import { accountStore, serviceClient, userFrom } from '../../server/supabaseStores'

export default async (req: Request) => {
  try {
    const db = serviceClient(Netlify.env.get('SUPABASE_URL'), Netlify.env.get('SUPABASE_SECRET_KEY'))
    const userId = await userFrom(req, db)
    if (!userId) return Response.json({ error: 'signed_out' }, { status: 401 })
    const { confirm } = (await req.json().catch(() => ({}))) as { confirm?: unknown }
    const secret = Netlify.env.get('STRIPE_SECRET_KEY')
    const result = await deleteAccount(accountStore(db), secret ? new Stripe(secret) : null, userId, confirm)
    console.log(`account deleted: ${result.files} files, billing ${result.billing}`) // no names or emails in the log
    return Response.json({ deleted: true, ...result })
  } catch (e) {
    if (e instanceof AccountError) {
      return Response.json({ error: e.code, message: e.message }, { status: e.code === 'bad_confirm' ? 400 : 503 })
    }
    console.error('account delete failed', e)
    return Response.json({ error: 'failed' }, { status: 500 })
  }
}

export const config: Config = {
  path: '/api/account/delete',
  method: 'POST',
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
