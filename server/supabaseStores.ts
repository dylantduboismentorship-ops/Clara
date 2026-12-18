/**
 * The real database and storage behind the lab and visit jobs (server-only, secret key).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { LabFile, LabRow, LabStore } from './labs'
import type { VisitRow, VisitStore } from './visits'
import type { BillingProfile, BillingStore } from './billing'
import type { AccountStore } from './account'
import type { FamilyStore, Invite } from './family'

export const BUCKET = 'health-files'

export function serviceClient(url: string | undefined, secret: string | undefined): SupabaseClient {
  if (!url || !secret) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must be set in Netlify')
  return createClient(url, secret, { auth: { persistSession: false } })
}

/** The signed-in person making the request, from their Supabase session token. */
export async function userFrom(req: Request, db: SupabaseClient): Promise<string | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return null
  const { data, error } = await db.auth.getUser(token)
  return error || !data.user ? null : data.user.id
}

const must = (error: { message: string } | null, what: string) => {
  if (error) throw new Error(`${what}: ${error.message}`)
}

/** Free tries live on the profile; the database functions keep the count honest. */
function tries(db: SupabaseClient, kind: 'lab' | 'visit') {
  return {
    async claim(userId: string) {
      const { data, error } = await db.rpc('claim_try', { who: userId, kind })
      must(error, 'check plan')
      return data === true
    },
    async refund(userId: string) {
      const { error } = await db.rpc('refund_try', { who: userId, kind })
      must(error, 'refund free try')
    },
  }
}

export function labStore(db: SupabaseClient): LabStore {
  return {
    ...tries(db, 'lab'),
    async get(id) {
      const { data, error } = await db.from('lab_reports').select('id, user_id, status, files').eq('id', id).maybeSingle()
      must(error, 'load report')
      return data as LabRow | null
    },
    async update(id, patch) {
      const { error } = await db.from('lab_reports').update(patch).eq('id', id)
      must(error, 'save report')
    },
    async download(path): Promise<LabFile> {
      const { data, error } = await db.storage.from(BUCKET).download(path)
      must(error, 'download file')
      return { bytes: new Uint8Array(await data!.arrayBuffer()), mediaType: data!.type || 'application/octet-stream' }
    },
  }
}

export function visitStore(db: SupabaseClient): VisitStore {
  return {
    ...tries(db, 'visit'),
    async get(id) {
      const { data, error } = await db
        .from('visits')
        .select('id, user_id, status, audio_path, provider_name, started_at')
        .eq('id', id)
        .maybeSingle()
      must(error, 'load visit')
      return data as VisitRow | null
    },
    async update(id, patch) {
      const { error } = await db.from('visits').update(patch).eq('id', id)
      must(error, 'save visit')
    },
    async signedAudioUrl(path) {
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 60 * 60)
      must(error, 'sign audio link')
      return data!.signedUrl
    },
    async deleteAudio(path) {
      const { error } = await db.storage.from(BUCKET).remove([path])
      must(error, 'delete audio')
    },
    async vocabulary(userId) {
      const [meds, providers] = await Promise.all([
        db.from('medications').select('name, ingredients').eq('user_id', userId),
        db.from('providers').select('name').eq('user_id', userId),
      ])
      const words: string[] = []
      for (const m of (meds.data ?? []) as { name: string; ingredients: { name: string }[] }[]) {
        words.push(m.name, ...(m.ingredients ?? []).map((i) => i.name))
      }
      for (const p of (providers.data ?? []) as { name: string }[]) words.push(p.name)
      return words
    },
    async addMessage(visitId, userId, role, content) {
      const { error } = await db.from('visit_messages').insert({ visit_id: visitId, user_id: userId, role, content })
      must(error, 'save message')
    },
  }
}

/** The signed-in person with their email (for Stripe's checkout page). */
export async function personFrom(req: Request, db: SupabaseClient): Promise<{ userId: string; email: string | null } | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return null
  const { data, error } = await db.auth.getUser(token)
  return error || !data.user ? null : { userId: data.user.id, email: data.user.email ?? null }
}

export function billingStore(db: SupabaseClient): BillingStore {
  return {
    async profile(userId) {
      const { data, error } = await db.from('profiles').select('plan, stripe_customer_id, stripe_subscription_id').eq('id', userId).maybeSingle()
      must(error, 'load plan')
      return data as BillingProfile | null
    },
    async userForCustomer(customerId) {
      const { data, error } = await db.from('profiles').select('id').eq('stripe_customer_id', customerId).maybeSingle()
      must(error, 'find customer')
      return (data as { id: string } | null)?.id ?? null
    },
    async setCustomer(userId, customerId) {
      const { error } = await db.from('profiles').update({ stripe_customer_id: customerId }).eq('id', userId)
      must(error, 'save customer')
    },
    async saveSubscription(userId, state) {
      const { error } = await db.from('profiles').update(state).eq('id', userId)
      must(error, 'save subscription')
    },
  }
}

/** What "Delete my account" needs: the Stripe customer, the person's files, and the account. */
export function accountStore(db: SupabaseClient): AccountStore {
  return {
    async stripeCustomer(userId) {
      const { data, error } = await db.from('profiles').select('stripe_customer_id').eq('id', userId).maybeSingle()
      must(error, 'load billing')
      return (data as { stripe_customer_id: string | null } | null)?.stripe_customer_id ?? null
    },
    async list(prefix) {
      const out: { name: string; folder: boolean }[] = []
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await db.storage.from(BUCKET).list(prefix, { limit: 1000, offset })
        must(error, 'list files')
        for (const item of data ?? []) out.push({ name: item.name, folder: item.id === null })
        if ((data ?? []).length < 1000) return out
      }
    },
    async removeFiles(paths) {
      const { error } = await db.storage.from(BUCKET).remove(paths)
      must(error, 'delete files')
    },
    async deleteUser(userId) {
      const { error } = await db.auth.admin.deleteUser(userId)
      if (error && !/not.?found/i.test(error.message)) must(error, 'delete account')
    },
  }
}

/** Family invites: find one by its link, record the family member's own consent, send the welcome text. */
export function familyStore(db: SupabaseClient): FamilyStore {
  return {
    async findInvite(token) {
      const { data: m, error } = await db
        .from('family_members')
        .select('id, user_id, name, alerts, phone, sms_opt_in')
        .eq('invite_token', token)
        .maybeSingle()
      must(error, 'load invite')
      if (!m) return null
      const { data: p, error: pe } = await db.from('profiles').select('full_name, plan').eq('id', m.user_id).maybeSingle()
      must(pe, 'load account')
      if (!p) return null
      return { ...m, owner_name: p.full_name, owner_plan: p.plan } as Invite
    },
    async optIn(id, phone, consentText) {
      const { error } = await db
        .from('family_members')
        .update({ phone, sms_opt_in: true, sms_opt_in_at: new Date().toISOString(), sms_consent_text: consentText })
        .eq('id', id)
      must(error, 'save consent')
    },
    async queueWelcome(i) {
      const { error } = await db.from('notices').insert({
        user_id: i.user_id,
        family_member_id: i.id,
        kind: 'family_welcome',
        dedupe_key: `family_welcome:${i.id}:${new Date().toISOString()}`,
        data: { alerts: i.alerts },
      })
      must(error, 'queue welcome text')
    },
  }
}
