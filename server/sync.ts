import { z } from 'zod'
import { KINDS, type Json, type Kind } from '../src/lib/records'
import { lockCalendar, reschedule, shapes } from './calendar'
import { tx } from './db'
import { gateSoon, setGate } from './gate'

export const syncBody = z.object({
  cursor: z.number().int().min(0),
  changes: z.array(z.object({
    kind: z.enum(KINDS), id: z.string().min(1).max(100),
    /** the revision this edit was based on, 0 if new */
    base: z.number().int().min(0), data: z.record(z.string(), z.unknown()).nullable(),
  })).max(400),
})
const MAX_ITEMS = 20000

export interface Change { kind: Kind; id: string; rev: number; data: Json | null }

/**
 * Accepts edits made against the latest revision and returns everything newer than the cursor.
 * An edit made against an older revision is not applied: the newer version goes back to be merged there.
 */
export async function sync(userId: string, { cursor, changes }: z.infer<typeof syncBody>) {
  let wake = false
  const out = await tx(async (c) => {
    let rev = Number((await lockCalendar(c, userId)).rev)
    // A cursor from the future means this device knew another copy of the data. Send everything.
    const since = cursor > rev ? 0 : cursor
    const applied: { kind: Kind; id: string; rev: number }[] = []
    const rejected: { kind: Kind; id: string }[] = []

    if (changes.length) {
      const { rows } = await c.query(
        `select kind, id, rev from items where user_id = $1 and (kind, id) in (select * from unnest($2::text[], $3::text[]))`,
        [userId, changes.map((x) => x.kind), changes.map((x) => x.id)])
      const current = new Map(rows.map((r) => [`${r.kind}/${r.id}`, Number(r.rev)]))
      const { rows: [{ n }] } = await c.query('select count(*)::int as n from items where user_id = $1', [userId])
      let count = n
      for (const x of changes) {
        const have = current.get(`${x.kind}/${x.id}`) ?? 0
        if (have !== x.base && !(have === 0 && since === 0)) continue // comes back below, for merging
        const parsed = x.data === null ? null : shapes[x.kind].safeParse(x.data)
        if ((parsed && !parsed.success) || (!have && ++count > MAX_ITEMS)) { rejected.push({ kind: x.kind, id: x.id }); continue }
        rev++
        await c.query(
          `insert into items (user_id, kind, id, data, rev) values ($1, $2, $3, $4, $5)
           on conflict (user_id, kind, id) do update set data = excluded.data, rev = excluded.rev`,
          [userId, x.kind, x.id, parsed ? JSON.stringify(parsed.data) : null, rev])
        applied.push({ kind: x.kind, id: x.id, rev })
      }
      await c.query('update calendars set rev = $2 where user_id = $1', [userId, rev])
      if (applied.some((a) => a.kind === 'task' || a.kind === 'prefs')) wake = gateSoon(await reschedule(c, userId, Date.now()))
    }

    const mine = new Set(applied.map((a) => `${a.kind}/${a.id}`))
    const stale = changes.filter((x) => !mine.has(`${x.kind}/${x.id}`))
    const { rows } = await c.query(
      `select kind, id, rev, data from items where user_id = $1
       and (rev > $2 or (kind, id) in (select * from unnest($3::text[], $4::text[]))) order by rev`,
      [userId, since, stale.map((x) => x.kind), stale.map((x) => x.id)])
    return {
      cursor: rev, applied, rejected,
      changes: rows.map((r): Change => ({ kind: r.kind, id: r.id, rev: Number(r.rev), data: r.data })).filter((r) => !mine.has(`${r.kind}/${r.id}`)),
    }
  })
  if (wake) await setGate().catch((e) => console.error('gate', e))
  return out
}
