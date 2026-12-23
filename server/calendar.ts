import { z } from 'zod'
import { nextDue } from '../src/lib/due'
import { fromRecords, type Json, type Kind, type Records } from '../src/lib/records'
import { validTz } from '../src/lib/tz'
import { HATCHES, type Prefs } from '../src/lib/types'
import { pool, type Tx } from './db'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const id = z.string().min(1).max(100)
const pos = z.number().int().min(0).max(1000)
const minutes = z.number().int().min(0).max(1440)

/** What each kind of record may hold. Anything else is dropped. */
export const shapes = {
  task: z.object({
    id, title: z.string().max(500), notes: z.string().max(20000), date: day.nullable(), time: minutes.nullable(), dur: minutes,
    project: id.nullable(), flag: z.boolean(), repeat: z.enum(['none', 'daily', 'weekdays', 'weekly', 'monthly']),
    steps: z.array(z.object({ id, text: z.string().max(500), done: z.boolean() })).max(200),
    done: z.boolean(), doneOn: z.array(day).max(5000), skip: z.array(day).max(5000), doneAt: day.nullable().default(null),
  }),
  project: z.object({ id, name: z.string().max(100), hatch: z.enum(HATCHES), pos }),
  habit: z.object({ id, name: z.string().max(100), days: z.array(day).max(5000), hatch: z.enum(HATCHES).optional(), pos }),
  blueprint: z.object({ id, name: z.string().max(100), hatch: z.enum(HATCHES), lines: z.string().max(5000), pos }),
  session: z.object({ id, at: z.number(), min: z.number().min(0).max(600), task: id.nullable() }),
  note: z.object({ text: z.string().max(50000) }),
  prefs: z.object({
    accent: z.enum(['orange', 'green', 'magenta']), weekStart: z.union([z.literal(0), z.literal(1)]), h24: z.boolean(),
    lead: z.number().int().min(0).max(1440), digest: z.boolean(), digestAt: minutes, tz: z.string().max(64).refine(validTz),
    goal: z.number().int().min(1).max(20).default(3), planned: day.nullable().default(null), wrapped: day.nullable().default(null),
    unlocked: z.array(z.string().max(40)).max(100).default([]), nudge: z.boolean().default(false), nudgeAt: minutes.default(1200),
  }),
} satisfies Record<Kind, z.ZodType>

export const basePrefs: Prefs = { accent: 'orange', weekStart: 1, h24: true, lead: 0, digest: false, digestAt: 420, tz: 'UTC', goal: 3, planned: null, wrapped: null, unlocked: [], nudge: false, nudgeAt: 1200 }

type Q = Pick<Tx, 'query'>
export async function loadCalendar(userId: string, q: Q = pool, kinds: Kind[] = ['task', 'project', 'prefs']) {
  const { rows } = await q.query('select kind, id, data from items where user_id = $1 and data is not null and kind = any($2)', [userId, kinds])
  const records: Records = new Map(rows.map((r: { kind: string; id: string; data: Json }) => [`${r.kind}/${r.id}`, r.data]))
  const d = fromRecords(records)
  return { ...d, prefs: { ...basePrefs, ...d.prefs } }
}

export async function lockCalendar(c: Tx, userId: string) {
  await c.query('insert into calendars (user_id) values ($1) on conflict do nothing', [userId])
  const { rows } = await c.query('select * from calendars where user_id = $1 for update', [userId])
  return rows[0] as { rev: string; next_at: Date | null; checked_at: Date }
}

/** Works out when this person next needs something sent. */
export async function reschedule(c: Tx, userId: string, after: number) {
  const { tasks, prefs } = await loadCalendar(userId, c, ['task', 'prefs'])
  const push = !!(await c.query('select 1 from push_subs where user_id = $1 limit 1', [userId])).rowCount
  // Look again within a month, so far-off repeats are picked up.
  const soonest = nextDue(tasks, prefs, { push }, after)
  const at = push || prefs.digest ? Math.min(soonest ?? Infinity, after + 30 * 864e5) : null
  await c.query('update calendars set next_at = $2 where user_id = $1', [userId, at === null ? null : new Date(at)])
  return at
}
