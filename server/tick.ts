import { createHmac } from 'node:crypto'
import { sendNotification } from 'web-push'
import { buildings, streakOf } from '../src/lib/build'
import { fmtDur, fmtTime } from '../src/lib/date'
import { dueBetween, type Due } from '../src/lib/due'
import { load, occOn, overdue } from '../src/lib/tasks'
import { dayIn } from '../src/lib/tz'
import type { Prefs, Task } from '../src/lib/types'
import { loadCalendar, reschedule } from './calendar'
import { pool, tx } from './db'
import { env } from './env'
import { readGate, setGate } from './gate'
import { html, layout, mailReady, sendMail } from './mail'

/** Older than this and a reminder is noise. */
const LATE = 60 * 6e4

export interface Push { title: string; body: string; url: string; tag: string }
type Sub = { endpoint: string; p256dh: string; auth: string }
export const sender = {
  async push(sub: Sub, p: Push): Promise<'ok' | 'gone'> {
    if (!env.vapid) return 'ok'
    try {
      await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(p), {
        TTL: 1800, urgency: 'high', timeout: 8000, vapidDetails: { subject: env.appUrl.startsWith('https:') ? env.appUrl : 'mailto:dev@localhost.test', ...env.vapid },
      })
      return 'ok'
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) return 'gone'
      throw e
    }
  },
}

export async function pushTo(userId: string, p: Push) {
  const { rows } = await pool.query<Sub>('select endpoint, p256dh, auth from push_subs where user_id = $1', [userId])
  let ok = 0
  await Promise.all(rows.map(async (s) => {
    try {
      if ((await sender.push(s, p)) === 'gone') await pool.query('delete from push_subs where endpoint = $1', [s.endpoint])
      else ok++
    } catch (e) { console.error('push', (e as Error).message) }
  }))
  return ok
}

export const unsubscribeToken = (userId: string) => `${userId}.${createHmac('sha256', env.secret).update(`unsubscribe/${userId}`).digest('base64url')}`

async function digest(userId: string, date: string, tasks: Task[], prefs: Prefs) {
  const { rows } = await pool.query('select email from "user" where id = $1', [userId])
  if (!rows[0]) return
  const occ = occOn(tasks, date).filter((o) => !o.done)
  const late = overdue(tasks, date)
  const when = (t: Task) => (t.time === null ? 'Any time' : fmtTime(t.time, prefs.h24))
  const head = occ.length ? `${occ.length} ${occ.length === 1 ? 'task' : 'tasks'}, ${fmtDur(load(occ))}` : 'Nothing planned today'
  const more = late.length ? `${late.length} unfinished from earlier days.` : ''
  const off = `${env.appUrl}/api/unsubscribe?t=${encodeURIComponent(unsubscribeToken(userId))}`
  const link = `${env.appUrl}/#day/${date}`
  await sendMail({
    to: rows[0].email,
    subject: `Today: ${head.toLowerCase().replace(/^nothing/, 'nothing')}`,
    text: [head, '', ...occ.map((o) => `${when(o.task)}  ${o.task.title}`), ...(more ? ['', more] : []), '', link, '', `Stop these emails: ${off}`].join('\n'),
    html: layout(
      `<p style="margin:0 0 16px;font-size:24px;font-weight:bold">${head}</p><table style="width:100%;border-collapse:collapse;font-size:15px">${occ.map((o) =>
        `<tr><td style="border-top:1px solid #dce2ee;padding:9px 12px 9px 0;white-space:nowrap;color:#586482">${when(o.task)}</td><td style="border-top:1px solid #dce2ee;padding:9px 0;width:100%">${html(o.task.title)}</td></tr>`).join('')}</table>${
        more ? `<p style="margin:16px 0 0;font-size:15px">${more}</p>` : ''}<p style="margin:22px 0 0"><a href="${link}" style="display:inline-block;background:#2f49f5;border-radius:18px;color:#fff;padding:11px 20px;text-decoration:none;font-weight:bold;font-size:15px">Open today</a></p>`,
      `You asked for this each morning. <a href="${off}" style="color:#586482">Stop these emails</a>`),
    headers: { 'List-Unsubscribe': `<${off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  })
}

async function deliver(userId: string, d: Due, tasks: Task[], prefs: Prefs) {
  // Claimed before sending: a crash can lose one reminder, but never repeat it.
  const claimed = await pool.query('insert into sent (user_id, key) values ($1, $2) on conflict do nothing', [userId, d.key])
  if (!claimed.rowCount) return 0
  if (d.kind === 'digest') { if (!mailReady()) return 0; await digest(userId, d.date, tasks, prefs); return 1 }
  if (d.kind === 'nudge') {
    const built = buildings(await loadCalendar(userId, pool, ['task', 'project', 'habit', 'session']), (ms) => dayIn(ms, prefs.tz))
    if (built.has(d.date)) return 0 // something was finished today, so leave them in peace
    const run = streakOf(built, d.date).now
    return pushTo(userId, { title: run > 1 ? `Keep your ${run}-day streak` : 'Your site is quiet today', body: 'One small thing is enough to build a floor.', url: `/#day/${d.date}`, tag: 'nudge' })
  }
  const t = d.task!
  const at = fmtTime(t.time!, prefs.h24)
  return pushTo(userId, { title: t.title, body: prefs.lead ? `At ${at}, in ${fmtDur(prefs.lead)}` : `Now, until ${fmtTime(t.time! + t.dur, prefs.h24)}`, url: `/#day/${d.date}`, tag: d.key })
}

/** One scheduler run. Returns early, without touching the database, when nothing can be due. */
export async function tick(now = Date.now()) {
  if (now < (await readGate())) return { slept: true, sent: 0 }
  let sent = 0
  for (let round = 0; round < 20; round++) {
    const batch = await tx(async (c) => {
      const { rows } = await c.query('select user_id, checked_at from calendars where next_at <= $1 order by next_at limit 50 for update skip locked', [new Date(now)])
      const out: { userId: string; due: Due[]; tasks: Task[]; prefs: Prefs }[] = []
      for (const r of rows) {
        const cal = await loadCalendar(r.user_id, c, ['task', 'prefs'])
        const from = Math.max(r.checked_at.getTime(), now - LATE)
        out.push({ userId: r.user_id, due: dueBetween(cal.tasks, cal.prefs, { push: true }, from, now), ...cal })
        await c.query('update calendars set checked_at = $2 where user_id = $1', [r.user_id, new Date(now)])
        await reschedule(c, r.user_id, now)
      }
      return out
    })
    if (!batch.length) break
    for (const b of batch) for (const d of b.due) {
      try { sent += await deliver(b.userId, d, b.tasks, b.prefs) } catch (e) { console.error('deliver', (e as Error).message) }
    }
  }
  await pool.query(`delete from sent where at < now() - interval '3 days'`)
  await pool.query('delete from limits where until < now()')
  await setGate(now)
  return { slept: false, sent }
}
