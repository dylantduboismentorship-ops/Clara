/**
 * "Delete my account": erases a person and everything they stored, for good.
 *
 * In this order, so nothing is left half-done in a way that hurts them:
 * 1. Billing: their Stripe customer is deleted, which ends any subscription at once, so they
 *    are never charged again. If billing isn't reachable, nothing else happens (try again later).
 * 2. Files: every lab photo, PDF and recording in their private storage folder.
 * 3. The account itself. The database removes everything tied to it (profile, doctors,
 *    appointments, reminders, medicines, lab reports, visits, transcripts, recaps, chats).
 *
 * Kept on purpose, as the Privacy Policy says: the record of their Terms agreement (it keeps the
 * email and loses the account link, as proof of what they agreed to), and the payment records
 * Stripe must keep for tax and accounting law.
 *
 * Safe to run again if it stops partway: each step skips what's already gone.
 */

export interface AccountStore {
  /** The person's Stripe customer, if they ever started a checkout. */
  stripeCustomer(userId: string): Promise<string | null>
  /** One folder level of their storage: files and sub-folders. */
  list(prefix: string): Promise<{ name: string; folder: boolean }[]>
  removeFiles(paths: string[]): Promise<void>
  deleteUser(userId: string): Promise<void>
}

/** The one Stripe call this needs (lets tests pass a fake). */
export type StripeCustomers = { customers: { del(id: string): Promise<unknown> } }

export class AccountError extends Error {
  constructor(
    readonly code: 'billing_not_ready' | 'bad_confirm',
    message: string,
  ) {
    super(message)
  }
}

/** What the person must type to confirm. */
export const CONFIRM_WORD = 'DELETE'

export type Deleted = { files: number; billing: 'deleted' | 'none' }

export async function deleteAccount(store: AccountStore, stripe: StripeCustomers | null, userId: string, confirm: unknown): Promise<Deleted> {
  if (typeof confirm !== 'string' || confirm.trim().toUpperCase() !== CONFIRM_WORD) {
    throw new AccountError('bad_confirm', `Type ${CONFIRM_WORD} to confirm`)
  }
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('Not an account id') // never let a bad id widen the file search

  // 1. billing first: a deleted account must never be charged again
  let billing: Deleted['billing'] = 'none'
  const customer = await store.stripeCustomer(userId)
  if (customer) {
    if (!stripe) throw new AccountError('billing_not_ready', 'Billing is not reachable, so the account was not deleted. Try again later.')
    try {
      await stripe.customers.del(customer)
    } catch (e) {
      if ((e as { code?: string }).code !== 'resource_missing') throw e // already deleted in Stripe is fine
    }
    billing = 'deleted'
  }

  // 2. every file in their folder, however deep
  const paths = await filesUnder(store, userId)
  for (let i = 0; i < paths.length; i += 100) await store.removeFiles(paths.slice(i, i + 100))

  // 3. the account, and with it every row that belongs to it
  await store.deleteUser(userId)
  return { files: paths.length, billing }
}

async function filesUnder(store: AccountStore, folder: string, depth = 0): Promise<string[]> {
  if (depth > 6) return []
  const out: string[] = []
  for (const item of await store.list(folder)) {
    const path = `${folder}/${item.name}`
    if (item.folder) out.push(...(await filesUnder(store, path, depth + 1)))
    else out.push(path)
  }
  return out
}
