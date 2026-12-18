import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, pickedUp, refillStatus, runsOutWords } from './refills'

const r = { daysSupply: 30, lastFilled: '2027-01-01', rxNumber: '1234567', refillsLeft: 2 }

describe('refill tracking', () => {
  it('works out when a fill runs out, across months and leap years', () => {
    expect(addDays('2027-01-01', 30)).toBe('2027-01-31')
    expect(addDays('2028-02-15', 30)).toBe('2028-03-16')
    expect(daysBetween('2027-01-25', '2027-01-31')).toBe(6)
  })

  it('is quiet until about a week before, then says it is time', () => {
    expect(refillStatus(r, '2027-01-10')).toMatchObject({ stage: 'ok', daysLeft: 21, runsOut: '2027-01-31' })
    expect(refillStatus(r, '2027-01-24')).toMatchObject({ stage: 'soon', daysLeft: 7 })
    expect(refillStatus(r, '2027-02-02')).toMatchObject({ stage: 'out', daysLeft: -2 })
  })

  it('remembers a refill was requested, until the next fill is picked up', () => {
    expect(refillStatus({ ...r, requestedOn: '2027-01-26' }, '2027-01-27').stage).toBe('requested')
    const next = pickedUp({ ...r, requestedOn: '2027-01-26' }, '2027-01-29')
    expect(next).toEqual({ daysSupply: 30, lastFilled: '2027-01-29', rxNumber: '1234567', refillsLeft: 1 })
    expect(refillStatus(next, '2027-01-29').stage).toBe('ok')
  })

  it('flags when no refills are left, and never counts below zero', () => {
    const last = pickedUp(pickedUp(pickedUp(r, '2027-01-31'), '2027-03-02'), '2027-04-01')
    expect(last.refillsLeft).toBe(0)
    expect(refillStatus(last, '2027-04-02').noRefillsLeft).toBe(true)
    expect(pickedUp({ ...r, refillsLeft: undefined }, '2027-01-31').refillsLeft).toBeUndefined()
  })

  it('reads naturally', () => {
    expect([runsOutWords(0), runsOutWords(1), runsOutWords(5)]).toEqual(['today', 'tomorrow', 'in 5 days'])
  })
})
