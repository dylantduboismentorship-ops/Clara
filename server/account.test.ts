import { describe, expect, it } from 'vitest'
import { AccountError, deleteAccount, type AccountStore, type StripeCustomers } from './account'

const U = '11111111-2222-3333-4444-555555555555'

/** A pretend storage tree and account, recording what gets deleted and in what order. */
function fakeStore(files: string[], customer: string | null = null) {
  const steps: string[] = []
  const left = new Set(files)
  let userGone = false
  const store: AccountStore = {
    async stripeCustomer() {
      return customer
    },
    async list(prefix) {
      const seen = new Map<string, boolean>()
      for (const f of left) {
        if (!f.startsWith(prefix + '/')) continue
        const rest = f.slice(prefix.length + 1).split('/')
        seen.set(rest[0], rest.length > 1)
      }
      return [...seen].map(([name, folder]) => ({ name, folder }))
    },
    async removeFiles(paths) {
      steps.push(`files:${paths.length}`)
      paths.forEach((p) => left.delete(p))
    },
    async deleteUser(id) {
      steps.push(`user:${id}`)
      userGone = true
    },
  }
  return { store, steps, left, gone: () => userGone }
}

function fakeStripe(fail?: { code?: string }) {
  const deleted: string[] = []
  const stripe: StripeCustomers = {
    customers: {
      del: async (id: string) => {
        if (fail) throw Object.assign(new Error('stripe says no'), fail)
        deleted.push(id)
        return { id, deleted: true }
      },
    },
  }
  return { stripe, deleted }
}

describe('delete my account', () => {
  it('erases every file at any depth, then the account', async () => {
    const files = [`${U}/labs/a/1.jpg`, `${U}/labs/a/2.jpg`, `${U}/labs/b/1.pdf`, `${U}/visits/v1.webm`, 'someone-else/labs/x/1.jpg']
    const f = fakeStore(files)
    const r = await deleteAccount(f.store, null, U, 'DELETE')
    expect(r).toEqual({ files: 4, billing: 'none' })
    expect([...f.left]).toEqual(['someone-else/labs/x/1.jpg']) // only theirs
    expect(f.steps.at(-1)).toBe(`user:${U}`) // the account goes last
  })

  it('ends billing before anything else, so they are never charged again', async () => {
    const f = fakeStore([`${U}/visits/v1.webm`], 'cus_9')
    const s = fakeStripe()
    const r = await deleteAccount(f.store, s.stripe, U, 'delete ')
    expect(s.deleted).toEqual(['cus_9'])
    expect(r.billing).toBe('deleted')
    expect(f.gone()).toBe(true)
  })

  it('stops without deleting anything if a paying account cannot reach billing', async () => {
    const f = fakeStore([`${U}/visits/v1.webm`], 'cus_9')
    await expect(deleteAccount(f.store, null, U, 'DELETE')).rejects.toBeInstanceOf(AccountError)
    await expect(deleteAccount(f.store, fakeStripe({ code: 'api_error' }).stripe, U, 'DELETE')).rejects.toThrow()
    expect(f.left.size).toBe(1)
    expect(f.gone()).toBe(false)
  })

  it('carries on if Stripe already deleted the customer (a second try)', async () => {
    const f = fakeStore([], 'cus_9')
    const r = await deleteAccount(f.store, fakeStripe({ code: 'resource_missing' }).stripe, U, 'DELETE')
    expect(r.billing).toBe('deleted')
    expect(f.gone()).toBe(true)
  })

  it('needs the word DELETE, and a real account id', async () => {
    const f = fakeStore([`${U}/visits/v1.webm`])
    await expect(deleteAccount(f.store, null, U, 'yes')).rejects.toMatchObject({ code: 'bad_confirm' })
    await expect(deleteAccount(f.store, null, U, undefined)).rejects.toMatchObject({ code: 'bad_confirm' })
    await expect(deleteAccount(f.store, null, '', 'DELETE')).rejects.toThrow()
    await expect(deleteAccount(f.store, null, '../x', 'DELETE')).rejects.toThrow()
    expect(f.gone()).toBe(false)
  })

  it('removes large folders in batches', async () => {
    const files = Array.from({ length: 250 }, (_, i) => `${U}/labs/r${i}/1.jpg`)
    const f = fakeStore(files)
    await deleteAccount(f.store, null, U, 'DELETE')
    expect(f.steps.filter((s) => s.startsWith('files:'))).toEqual(['files:100', 'files:100', 'files:50'])
    expect(f.left.size).toBe(0)
  })
})
