import { describe, expect, it, vi } from 'vitest'
import { FamilyError, acceptInvite, describeInvite, type FamilyStore, type Invite } from './family'

const TOKEN = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f'
const invite: Invite = {
  id: 'f1',
  user_id: 'u1',
  name: 'Sam Lee',
  alerts: ['appointments', 'refills'],
  phone: null,
  sms_opt_in: false,
  owner_name: 'Pat Lee',
  owner_plan: 'family',
}

function store(found: Invite | null = invite) {
  return {
    findInvite: vi.fn(async () => found),
    optIn: vi.fn(async () => {}),
    queueWelcome: vi.fn(async () => {}),
  } satisfies FamilyStore
}

describe('family invites', () => {
  it('shows first names only', async () => {
    expect(await describeInvite(store(), TOKEN)).toEqual({ owner: 'Pat', name: 'Sam', alerts: ['appointments', 'refills'], joined: false })
  })

  it('records the family member’s own number and the exact words they agreed to, then sends a welcome text', async () => {
    const s = store()
    expect(await acceptInvite(s, TOKEN, { phone: '(813) 555-0199', agree: true })).toEqual({ joined: true, already: false })
    expect(s.optIn).toHaveBeenCalledWith(
      'f1',
      '+18135550199',
      "Yes, In Your Corner can text me reminders from Clara about Pat's appointments and refills at this number. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help. Agreeing isn't required for Pat to use Clara.",
    )
    expect(s.queueWelcome).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', phone: '+18135550199', sms_opt_in: true }))
  })

  it('needs the box ticked and a real number', async () => {
    await expect(acceptInvite(store(), TOKEN, { phone: '8135550199' })).rejects.toMatchObject({ code: 'no_consent' })
    await expect(acceptInvite(store(), TOKEN, { phone: '555-0199', agree: true })).rejects.toMatchObject({ code: 'bad_phone' })
  })

  it("doesn't text twice when someone opens the link again", async () => {
    const s = store({ ...invite, phone: '+18135550199', sms_opt_in: true })
    expect(await acceptInvite(s, TOKEN, { phone: '813-555-0199', agree: true })).toEqual({ joined: true, already: true })
    expect(s.queueWelcome).not.toHaveBeenCalled()
  })

  it('turns away removed links, made-up links and accounts without the Family plan', async () => {
    await expect(describeInvite(store(null), TOKEN)).rejects.toMatchObject({ code: 'not_found' })
    const s = store()
    await expect(describeInvite(s, "x' or 1=1")).rejects.toBeInstanceOf(FamilyError)
    expect(s.findInvite).not.toHaveBeenCalled()
    await expect(acceptInvite(store({ ...invite, owner_plan: 'individual' }), TOKEN, { phone: '8135550199', agree: true })).rejects.toMatchObject({
      code: 'not_available',
    })
  })
})
