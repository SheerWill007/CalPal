import { describe, expect, it } from 'vitest'
import { addMonths, monthKeys } from './date'
import { parseQuick } from './parse'
import { blankTask, lanes, occOn, occursOn, streak } from './tasks'
import type { Project } from './types'

const T = '2026-12-22' // a Tuesday
const P: Project[] = [{ id: 'a', name: 'Studio', hatch: 'diag' }, { id: 'b', name: 'Side Work', hatch: 'dots' }]
const q = (s: string) => parseQuick(s, T, P)

describe('quick add', () => {
  it('reads a full sentence', () => {
    expect(q('Review drawings fri 14:00 1h #studio !')).toEqual({
      title: 'Review drawings', date: '2026-12-25', time: 840, dur: 60, project: 'a', flag: true,
    })
  })
  it('reads am/pm, ranges and "at"', () => {
    expect(q('Call mum tomorrow 5:30pm')).toMatchObject({ title: 'Call mum', date: '2026-12-23', time: 1050 })
    expect(q('Lunch 12-1pm')).toMatchObject({ title: 'Lunch', time: 720, dur: 60 })
    expect(q('Workshop 11-1pm')).toMatchObject({ time: 660, dur: 120 })
    expect(q('Standup 09:30-09:45')).toMatchObject({ time: 570, dur: 15 })
    expect(q('Pick up kids at 4')).toMatchObject({ title: 'Pick up kids', time: 960 })
  })
  it('reads lengths', () => {
    expect(q('Write 1.5h').dur).toBe(90)
    expect(q('Write 1h30').dur).toBe(90)
    expect(q('Write 1h 20m').dur).toBe(80)
    expect(q('Write for 45 min')).toMatchObject({ title: 'Write', dur: 45 })
  })
  it('reads dates', () => {
    expect(q('Rent 1 jan').date).toBe('2027-01-01')
    expect(q('Party Dec 31').date).toBe('2026-12-31')
    expect(q('Trip in 2 weeks').date).toBe('2027-01-05')
    expect(q('Review tue').date).toBe('2026-12-29')
    expect(q('Learn piano someday')).toMatchObject({ title: 'Learn piano', date: null })
  })
  it('reads repeats', () => {
    expect(q('Swim every thursday 7am')).toMatchObject({ title: 'Swim', repeat: 'weekly', date: '2026-12-24', time: 420 })
    expect(q('Standup every weekday 9:30')).toMatchObject({ repeat: 'weekdays', time: 570 })
  })
  it('leaves ordinary words and unknown tags alone', () => {
    expect(q('Monitor sales of 2-3 products').title).toBe('Monitor sales of 2-3 products')
    expect(q('Buy 12 marching boots').title).toBe('Buy 12 marching boots')
    expect(q('Post #nope').title).toBe('Post #nope')
    expect(q('Maybe satisfy Wedge')).toEqual({ title: 'Maybe satisfy Wedge' })
  })
})

describe('repeats', () => {
  it('covers weekdays, skips and month ends', () => {
    const w = blankTask({ date: '2026-12-21', repeat: 'weekdays', skip: ['2026-12-24'] })
    expect(['2026-12-20', '2026-12-23', '2026-12-24', '2026-12-26'].map((d) => occursOn(w, d))).toEqual([false, true, false, false])
    const m = blankTask({ date: '2026-01-31', repeat: 'monthly' })
    expect(occursOn(m, '2026-02-28')).toBe(true)
    expect(occursOn(m, '2026-03-30')).toBe(false)
  })
})

it('puts overlapping blocks in lanes', () => {
  const occ = occOn([
    blankTask({ date: T, time: 540, dur: 60 }), blankTask({ date: T, time: 570, dur: 60 }), blankTask({ date: T, time: 660, dur: 30 }),
  ], T)
  expect([...lanes(occ).values()]).toEqual([{ lane: 0, of: 2 }, { lane: 1, of: 2 }, { lane: 0, of: 1 }])
})

it('handles dates and streaks', () => {
  expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
  expect(monthKeys('2026-12-22', 1)).toHaveLength(35)
  expect(streak(['2026-12-21', '2026-12-20', '2026-12-18'], T)).toBe(2)
})
