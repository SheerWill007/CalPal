import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { advice, bestHour, buildings, earned, focusFloors, focusHours, nextUp, streakOf, totals } from './build'
import { fade, mix } from '../drawing/iso'
import { HUE } from './palette'
import { sampleData } from './sample'
import { blankTask } from './tasks'

const T = '2026-12-23'
const at = (day: string) => new Date(`${day}T10:00:00`).getTime()
const days = (...d: number[]) => new Map(d.map((n) => [`2026-12-${String(n).padStart(2, '0')}`, [{ id: 'x', hue: 'none' as const, kind: 'task' as const }]]))

describe('floors', () => {
  it('counts tasks, repeats, habits and focus on the day they were finished', () => {
    const b = buildings({
      projects: [{ id: 'p', name: 'P', hatch: 'dots' }],
      tasks: [
        blankTask({ id: 'late', project: 'p', date: '2026-12-20', done: true, doneAt: T }), blankTask({ id: 'old', date: '2026-12-20', done: true }), blankTask({ id: 'open', date: T }),
        blankTask({ id: 'r', date: '2026-12-01', repeat: 'daily', doneOn: ['2026-12-20', T] }),
      ],
      habits: [{ id: 'h', name: 'Read', days: [T], hatch: 'grid' }],
      sessions: [{ id: 's', at: at(T), min: 60, task: 'late' }, { id: 'tiny', at: at(T), min: 5, task: null }],
    })
    expect(b.get(T)!.map((f) => [f.kind, f.hue])).toEqual([['task', 'dots'], ['task', 'none'], ['habit', 'grid'], ['focus', 'dots'], ['focus', 'dots']])
    expect(b.get('2026-12-20')).toHaveLength(2)
  })
  it('turns focus into floors', () => expect([5, 10, 25, 45, 60].map(focusFloors)).toEqual([0, 1, 1, 2, 2]))
})

describe('streaks', () => {
  it('forgives one missed day, not two', () => {
    expect(streakOf(days(18, 19, 21, 22, 23), T)).toMatchObject({ now: 5, best: 5, today: true })
    expect([...streakOf(days(18, 19, 21, 22, 23), T).rests]).toEqual(['2026-12-20'])
    expect(streakOf(days(10, 11, 12, 13, 22, 23), T)).toMatchObject({ now: 2, best: 4 })
  })
  it('leaves today open until it is over', () => {
    expect(streakOf(days(20, 21, 22), T)).toMatchObject({ now: 3, holding: false, today: false })
    expect(streakOf(days(20, 21), T)).toMatchObject({ now: 2, holding: true })
    expect(streakOf(days(19, 20), T)).toMatchObject({ now: 0, best: 2 })
    expect(streakOf(new Map(), T)).toMatchObject({ now: 0, best: 0 })
  })
})

it('reaches milestones by floors, days and hours', () => {
  expect(earned({ floors: 30, focus: 299, best: 3 })).toEqual(['f10', 'd3'])
  expect(earned({ floors: 50, focus: 300, best: 7 })).toEqual(['f10', 'd3', 'h5', 'd7', 'f50'])
})

it('finds the hour someone focuses best', () => {
  const end = (h: number, m: number, min: number) => ({ id: `${h}${m}`, at: new Date(2026, 11, 23, h, m).getTime(), min, task: null })
  const h = focusHours([end(10, 20, 45)])
  expect([h[9], h[10], h.reduce((a, b) => a + b, 0)]).toEqual([25, 20, 45])
  expect(focusHours([end(11, 0, 25)])[10]).toBe(25)
  expect(bestHour([end(10, 0, 60)])).toBeNull()
  expect(bestHour([end(10, 0, 50), end(15, 0, 90)])).toBe(14)
  expect(bestHour([end(10, 0, 50), end(15, 0, 90)], Date.UTC(2027, 0, 1))).toBeNull()
})

it('picks one next task and one next step', () => {
  const a = blankTask({ id: 'a', date: T, time: 600, dur: 60 })
  const b = blankTask({ id: 'b', date: T, time: 900, flag: true })
  const c = blankTask({ id: 'c', date: T })
  expect(nextUp([a, b, c], T, 610)!.task.id).toBe('a') // on right now
  expect(nextUp([a, b, c], T, 700)!.task.id).toBe('b') // important
  expect(nextUp([{ ...a, done: true }, c], T, 700)!.task.id).toBe('c')
  expect(nextUp([], T, 700)).toBeNull()
  const base = { open: 3, done: 1, late: 0, planned: false, wrapped: false, hour: 10 }
  expect([advice(base), advice({ ...base, late: 2 }), advice({ ...base, open: 0 }), advice({ ...base, hour: 19 }), advice({ ...base, open: 0, done: 0 }), advice({ ...base, wrapped: true })]).toEqual(['focus', 'plan', 'wrap', 'wrap', 'plan', 'rest'])
})

it('has a sample worth looking at', () => {
  const s = sampleData()
  const b = buildings(s)
  const today = new Date().toLocaleDateString('sv')
  const k = streakOf(b, today)
  const t = totals(b, s.sessions, k.best)
  expect(earned(t)).toEqual(['f10', 'd3', 'h5', 'd7', 'f50'])
  expect(k.now).toBeGreaterThan(8)
  expect(k.rests.size).toBeGreaterThan(0)
})

it('uses the same colours on the page and in the drawings', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8').toLowerCase()
  for (const [k, hex] of Object.entries(HUE)) expect(css, k).toContain(`.c-${k} { --c: ${hex.toLowerCase()}`)
})

it('mixes short and long colours alike, since the build shortens them', () => {
  expect(mix('#fff', '#000', 0.5)).toBe(mix('#ffffff', '#000000', 0.5))
  expect(mix('#2F49F5', '#fff', 1)).toBe('#ffffff')
  expect(fade('#0af', 0.5)).toBe('rgba(0,170,255,0.5)')
})
