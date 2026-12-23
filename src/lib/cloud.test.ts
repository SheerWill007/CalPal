import { describe, expect, it } from 'vitest'
import { dueBetween, nextDue } from './due'
import { toICS } from './ics'
import { canon, fromRecords, merge, toRecords } from './records'
import { blankTask } from './tasks'
import { dayIn, toUtc, transitions } from './tz'
import type { Prefs } from './types'

const iso = (s: string) => Date.parse(s)
const prefs = (p: Partial<Prefs> = {}): Prefs => ({ accent: 'orange', weekStart: 1, h24: true, lead: 0, digest: false, digestAt: 420, tz: 'Asia/Kolkata', goal: 3, planned: null, wrapped: null, unlocked: [], nudge: false, nudgeAt: 1200, ...p })
const on = { push: true }

describe('time zones', () => {
  it('converts wall time, including half-hour zones and summer time', () => {
    expect(toUtc('2026-12-22', 540, 'Asia/Kolkata')).toBe(iso('2026-12-22T03:30Z'))
    expect(toUtc('2026-07-01', 540, 'Europe/London')).toBe(iso('2026-07-01T08:00Z'))
    expect(toUtc('2026-12-01', 540, 'America/New_York')).toBe(iso('2026-12-01T14:00Z'))
    expect(dayIn(iso('2026-12-22T20:00Z'), 'Asia/Kolkata')).toBe('2026-12-23')
  })
  it('finds clock changes', () => {
    expect(transitions(iso('2026-01-01'), iso('2026-12-31'), 'Europe/London').map((t) => new Date(t.at).toISOString()))
      .toEqual(['2026-03-29T01:00:00.000Z', '2026-10-25T01:00:00.000Z'])
    expect(transitions(iso('2026-01-01'), iso('2026-12-31'), 'Asia/Kolkata')).toEqual([])
  })
})

describe('reminders', () => {
  const t = blankTask({ id: 't', title: 'Call', date: '2026-12-22', time: 540 })
  it('fires once at the right moment, with lead time', () => {
    const p = prefs({ lead: 10 })
    expect(nextDue([t], p, on, iso('2026-12-22T00:00Z'))).toBe(iso('2026-12-22T03:20Z'))
    expect(dueBetween([t], p, on, iso('2026-12-22T03:19Z'), iso('2026-12-22T03:20Z'))).toHaveLength(1)
    expect(dueBetween([t], p, on, iso('2026-12-22T03:20Z'), iso('2026-12-22T03:21Z'))).toHaveLength(0)
  })
  it('ignores finished, untimed and unwanted ones', () => {
    const all = [{ ...t, done: true }, { ...t, time: null }]
    expect(nextDue(all, prefs(), on, 0)).toBeNull()
    expect(nextDue([t], prefs(), { push: false }, 0)).toBeNull()
  })
  it('keeps 9am at 9am across a clock change', () => {
    const r = blankTask({ id: 'r', date: '2026-03-27', time: 540, repeat: 'daily', doneOn: ['2026-03-28'] })
    const p = prefs({ tz: 'Europe/London' })
    expect(nextDue([r], p, on, iso('2026-03-27T10:00Z'))).toBe(iso('2026-03-29T08:00Z'))
  })
  it('handles a lead time that crosses midnight', () => {
    const early = { ...t, time: 5 }
    expect(dueBetween([early], prefs({ lead: 30 }), on, iso('2026-12-21T18:00Z'), iso('2026-12-21T18:10Z'))).toHaveLength(1)
  })
  it('nudges in the evening, only on devices that take pushes', () => {
    const p = prefs({ nudge: true })
    expect(nextDue([], p, on, iso('2026-12-22T10:00Z'))).toBe(iso('2026-12-22T14:30Z'))
    expect(dueBetween([], p, on, iso('2026-12-22T14:29Z'), iso('2026-12-22T14:30Z')).map((d) => d.key)).toEqual(['nudge/2026-12-22'])
    expect(nextDue([], p, { push: false }, 0)).toBeNull()
  })
  it('schedules the morning email daily', () => {
    expect(nextDue([], prefs({ digest: true }), on, iso('2026-12-22T01:30Z'))).toBe(iso('2026-12-23T01:30Z'))
  })
})

describe('sync records', () => {
  it('round-trips and ignores key order', () => {
    const d = { tasks: [blankTask({ id: 'a', title: 'A' })], projects: [{ id: 'p', name: 'P', hatch: 'diag' as const }], habits: [], sessions: [], notes: { '2026-12-22': 'hi' }, blueprints: [{ id: 'b', name: 'Morning', hatch: 'dots' as const, lines: 'Stretch 7am' }] }
    const { prefs: p, ...back } = fromRecords(toRecords(d, prefs()))
    expect(back).toEqual(d)
    expect(p).toEqual(prefs())
    expect(canon({ a: 1, b: [{ d: 1, c: 2 }] })).toBe(canon({ b: [{ c: 2, d: 1 }], a: 1 }))
  })
  it('keeps both people’s edits to different fields', () => {
    expect(merge({ title: 'A', time: 1 }, { title: 'B', time: 1 }, { title: 'A', time: 2 })).toEqual({ title: 'B', time: 2 })
  })
  it('combines ticks, removals and steps', () => {
    const b = { days: ['1', '2'], steps: [{ id: 'x', done: false }, { id: 'y', done: false }] }
    const m = { days: ['1', '2', '3'], steps: [{ id: 'x', done: true }, { id: 'y', done: false }] }
    const t = { days: ['2', '4'], steps: [{ id: 'x', done: false }, { id: 'z', done: false }] }
    expect(merge(b, m, t)).toEqual({ days: ['2', '4', '3'], steps: [{ id: 'x', done: true }, { id: 'z', done: false }] })
  })
  it('never drops note text', () => {
    expect(merge({ text: 'a' }, { text: 'mine' }, { text: 'theirs' }).text).toBe('theirs\n\nmine')
  })
})

it('writes a calendar other apps can read', () => {
  const ics = toICS([
    blankTask({ id: 'w', title: 'Stand-up, daily; short', date: '2026-12-19', time: 540, dur: 30, repeat: 'weekdays', skip: ['2026-12-22'] }),
    blankTask({ id: 'm', title: 'Rent', date: '2026-01-31', repeat: 'monthly' }),
    blankTask({ id: 'l', title: 'é'.repeat(60), date: '2026-12-22', time: 1425, dur: 30 }),
  ], [], 'Europe/London', iso('2026-12-22'))
  const flat = ics.replace(/\r\n /g, '')
  expect(flat).toContain('DTSTART;TZID=Europe/London:20261221T090000') // not the Saturday
  expect(flat).toContain('EXDATE;TZID=Europe/London:20261222T090000')
  expect(flat).toContain('SUMMARY:Stand-up\\, daily\\; short')
  expect(flat).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1')
  expect(flat).toContain('DTEND;TZID=Europe/London:20261223T001500')
  expect(flat).toMatch(/BEGIN:DAYLIGHT\r\nDTSTART:20260329T010000\r\nTZOFFSETFROM:\+0000\r\nTZOFFSETTO:\+0100/)
  for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
})
