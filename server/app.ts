import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { addDays } from '../src/lib/date'
import { toICS } from '../src/lib/ics'
import { occOn } from '../src/lib/tasks'
import { dayIn } from '../src/lib/tz'
import type { Task } from '../src/lib/types'
import { auth, codeMail } from './auth'
import { canEmailCodes, codeIsRight, sendCode, viaNeon } from './codes'
import { loadCalendar, lockCalendar, reschedule } from './calendar'
import { allow, pool, tx } from './db'
import { env } from './env'
import { setGate } from './gate'
import { layout, mailReady } from './mail'
import { sync, syncBody } from './sync'
import { pushTo, tick, unsubscribeToken } from './tick'

type User = { id: string; email: string; name: string }
export const app = new Hono<{ Variables: { user: User } }>()

const token = () => randomBytes(24).toString('base64url')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const TOKEN = /^[\w-]{32}$/
async function body<T>(c: Context, schema: z.ZodType<T>): Promise<T | null> {
  const r = schema.safeParse(await c.req.json().catch(() => null))
  return r.success ? r.data : null
}

app.onError((e, c) => { console.error(e); return c.json({ error: 'Something went wrong' }, 500) })
app.use('/api/*', bodyLimit({ maxSize: 4 * 1024 * 1024, onError: (c) => c.json({ error: 'Too large' }, 413) }))
app.use('/api/*', async (c, next) => { await next(); c.header('X-Content-Type-Options', 'nosniff'); if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store') })

app.get('/api/config', (c) => c.json({ email: canEmailCodes(), digest: mailReady(), google: !!env.google, push: env.vapid?.publicKey ?? null }))
app.post('/api/auth/email-otp/send-verification-otp', async (c) => {
  const b = await body(c, z.object({ email: z.email().max(200) }).loose())
  if (!b) return c.json({ message: 'Enter a valid email address.' }, 400)
  if (!(await allow(`otp/${b.email.toLowerCase()}`, 5, 60))) return c.json({ message: 'Too many codes for this address. Try again in an hour.' }, 429)
  if (viaNeon()) {
    const r = await sendCode(b.email)
    return r === 'sent' ? c.json({ success: true })
      : r === 'busy' ? c.json({ message: 'A lot of people are signing in. Try again in a few minutes.' }, 429)
      : c.json({ message: 'The email couldn’t be sent. Try again in a minute.' }, 502)
  }
  const note = { failed: false }
  const res = await codeMail.run(note, () => auth.handler(new Request(c.req.url, { method: 'POST', headers: c.req.raw.headers, body: JSON.stringify(b) })))
  return note.failed ? c.json({ message: 'The email couldn’t be sent. Try again in a minute.' }, 502) : res
})
app.post('/api/auth/sign-in/email-otp', async (c, next) => {
  if (!viaNeon()) return next()
  const b = await body(c, z.object({ email: z.email().max(200), otp: z.string().regex(/^\d{6}$/) }))
  if (!b) return c.json({ message: 'Enter the 6-digit code.' }, 400)
  if (!(await allow(`try/${b.email.toLowerCase()}`, 10, 15))) return c.json({ message: 'Too many tries. Wait a few minutes.' }, 429)
  if (!(await codeIsRight(b.email, b.otp))) return c.json({ message: 'That code didn’t work. Check it, or send a new one.' }, 400)
  // The address is proven, so sign in with a code only this server ever sees.
  const otp = await auth.api.createVerificationOTP({ body: { email: b.email, type: 'sign-in' } })
  return auth.handler(new Request(c.req.url, { method: 'POST', headers: c.req.raw.headers, body: JSON.stringify({ email: b.email, otp }) }))
})
app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))

app.post('/api/tick', async (c) => {
  const bearer = c.req.header('authorization')?.replace(/^Bearer /, '') ?? ''
  const ok = (env.trustNeonTrigger && c.req.header('x-neon-trigger-invocation-id')) || (env.tickSecret && same(bearer, env.tickSecret))
  return ok ? c.json(await tick()) : c.json({ error: 'No' }, 401)
})

// ── Links that work without signing in ──

app.get('/api/cal/:file', async (c) => {
  const t = c.req.param('file').replace(/\.ics$/, '')
  const { rows } = TOKEN.test(t) ? await pool.query('select user_id, rev from calendars where feed_token = $1', [t]) : { rows: [] }
  if (!rows[0]) return c.text('This calendar link no longer works.', 404)
  const etag = `"${rows[0].rev}"`
  if (c.req.header('if-none-match') === etag) return c.body(null, 304)
  const { tasks, projects, prefs } = await loadCalendar(rows[0].user_id)
  return c.body(toICS(tasks, projects, prefs.tz), 200, {
    'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="calpal.ics"', ETag: etag, 'Cache-Control': 'private, max-age=300',
  })
})

app.get('/api/public/:token', async (c) => {
  const t = c.req.param('token')
  const { rows } = TOKEN.test(t)
    ? await pool.query('select s.*, u.name from shares s join "user" u on u.id = s.user_id where token = $1', [t]) : { rows: [] }
  const s = rows[0]
  if (!s) return c.json({ error: 'This link no longer works.' }, 404)
  const { tasks, projects, prefs } = await loadCalendar(s.user_id)
  const busy = s.detail === 'busy'
  // Built field by field, so notes, steps and anything added later stay private.
  const show = (x: Task): Task => ({
    id: x.id, title: busy ? 'Busy' : x.title, notes: '', date: x.date, time: x.time, dur: x.dur, project: busy ? null : x.project,
    flag: false, repeat: x.repeat, steps: [], done: !busy && x.done, doneOn: busy ? [] : x.doneOn, skip: x.skip, doneAt: null,
  })
  const from = addDays(dayIn(Date.now(), prefs.tz), -62)
  const visible = s.scope === 'day'
    ? occOn(tasks, s.target).map((o) => ({ ...o.task, date: s.target, repeat: 'none' as const, done: o.done, doneOn: [], skip: [] }))
    : tasks.filter((x) => x.date && (x.repeat !== 'none' || x.date >= from) && (s.scope === 'all' || x.project === s.target))
  return c.json({
    name: s.name || null, scope: s.scope, day: s.scope === 'day' ? s.target : null, busy, weekStart: prefs.weekStart, h24: prefs.h24,
    tasks: visible.filter((x) => !busy || x.time !== null).map(show),
    projects: busy ? [] : projects.filter((p) => visible.some((x) => x.project === p.id)),
  }, 200, { 'X-Robots-Tag': 'noindex' })
})

const unsubscriber = (t: string) => { const id = t.split('.')[0]; return id && same(t, unsubscribeToken(id)) ? id : null }
app.get('/api/unsubscribe', (c) => {
  // A page with a button, because mail scanners open links by themselves.
  const ok = unsubscriber(c.req.query('t') ?? '')
  return c.html(layout(ok
    ? '<p style="font-size:18px;margin:0 0 18px">Stop the morning email?</p><form method="post"><button style="background:#2f49f5;border-radius:10px;color:#fff;border:0;padding:12px 20px;font-size:15px;font-weight:bold;cursor:pointer">Stop these emails</button></form>'
    : '<p style="font-size:16px;margin:0">This link isn’t valid. You can turn the email off in your CalPal account.</p>'), ok ? 200 : 400)
})
app.post('/api/unsubscribe', async (c) => {
  const id = unsubscriber(c.req.query('t') ?? '')
  if (!id) return c.text('Invalid link', 400)
  await tx(async (q) => {
    const rev = Number((await lockCalendar(q, id)).rev) + 1
    const r = await q.query(`update items set data = data || '{"digest": false}', rev = $2 where user_id = $1 and kind = 'prefs' and data is not null`, [id, rev])
    if (r.rowCount) await q.query('update calendars set rev = $2 where user_id = $1', [id, rev])
    await reschedule(q, id, Date.now())
  })
  return c.html(layout('<p style="font-size:18px;margin:0">Done. You won’t get the morning email any more.</p>'))
})

// ── Everything below needs an account ──

const me = new Hono<{ Variables: { user: User } }>()
me.use(async (c, next) => {
  const origin = c.req.header('origin')
  if (c.req.method !== 'GET' && origin && origin !== env.appUrl) return c.json({ error: 'Wrong origin' }, 403)
  const s = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!s) return c.json({ error: 'Signed out' }, 401)
  c.set('user', s.user)
  await next()
})

me.post('/sync', async (c) => {
  const b = await body(c, syncBody)
  return b ? c.json(await sync(c.get('user').id, b)) : c.json({ error: 'Bad request' }, 400)
})

const settle = async (id: string) => { await tx(async (q) => { await lockCalendar(q, id); await reschedule(q, id, Date.now()) }); await setGate() }

/** Only real push services, so the server can't be pointed at other machines. */
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/
const subscription = z.object({
  endpoint: z.url().max(1000).refine((u) => { const x = new URL(u); return x.protocol === 'https:' && !x.port && PUSH_HOSTS.test(x.hostname) }),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
})
me.post('/push', async (c) => {
  const b = await body(c, subscription)
  if (!b) return c.json({ error: 'This browser’s push service isn’t supported.' }, 400)
  const { id } = c.get('user')
  await pool.query(
    `insert into push_subs (endpoint, user_id, p256dh, auth) values ($1, $2, $3, $4)
     on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    [b.endpoint, id, b.keys.p256dh, b.keys.auth])
  await pool.query('delete from push_subs where user_id = $1 and endpoint not in (select endpoint from push_subs where user_id = $1 order by created_at desc limit 10)', [id])
  await settle(id)
  return c.json({ ok: true })
})
me.delete('/push', async (c) => {
  const b = await body(c, z.object({ endpoint: z.string().max(1000) }))
  if (b) await pool.query('delete from push_subs where endpoint = $1 and user_id = $2', [b.endpoint, c.get('user').id])
  await settle(c.get('user').id)
  return c.json({ ok: true })
})
me.post('/push/test', async (c) => c.json({ sent: await pushTo(c.get('user').id, { title: 'Reminders are on', body: 'This is what they look like.', url: '/', tag: 'test' }) }))

me.get('/links', async (c) => {
  const { id } = c.get('user')
  const feed = await pool.query('select feed_token from calendars where user_id = $1', [id])
  const shares = await pool.query('select token, scope, target, detail from shares where user_id = $1 order by created_at desc', [id])
  return c.json({ feed: feed.rows[0]?.feed_token ?? null, shares: shares.rows })
})
me.post('/feed', async (c) => {
  const t = token()
  await pool.query('insert into calendars (user_id, feed_token) values ($1, $2) on conflict (user_id) do update set feed_token = excluded.feed_token', [c.get('user').id, t])
  return c.json({ feed: t })
})
me.delete('/feed', async (c) => { await pool.query('update calendars set feed_token = null where user_id = $1', [c.get('user').id]); return c.json({ feed: null }) })

const share = z.object({ scope: z.enum(['all', 'project', 'day']), target: z.string().max(100).nullable(), detail: z.enum(['titles', 'busy']) })
  .refine((s) => (s.scope === 'all' ? s.target === null : !!s.target) && (s.scope !== 'day' || /^\d{4}-\d{2}-\d{2}$/.test(s.target!)))
me.post('/shares', async (c) => {
  const b = await body(c, share)
  if (!b) return c.json({ error: 'Bad request' }, 400)
  const { id } = c.get('user')
  const { rows } = await pool.query('select count(*)::int as n from shares where user_id = $1', [id])
  if (rows[0].n >= 50) return c.json({ error: 'You have 50 links. Remove one first.' }, 400)
  const t = token()
  await pool.query('insert into shares (token, user_id, scope, target, detail) values ($1, $2, $3, $4, $5)', [t, id, b.scope, b.target, b.detail])
  return c.json({ token: t, ...b })
})
me.delete('/shares/:token', async (c) => { await pool.query('delete from shares where token = $1 and user_id = $2', [c.req.param('token'), c.get('user').id]); return c.json({ ok: true }) })

me.delete('/account', async (c) => {
  const u = c.get('user')
  const b = await body(c, z.object({ email: z.string() }))
  if (b?.email.trim().toLowerCase() !== u.email.toLowerCase()) return c.json({ error: 'That isn’t the email for this account.' }, 400)
  await pool.query('delete from "user" where id = $1', [u.id]) // the rest goes with it
  // Neon's own record of the address, if it sent the codes
  if ((await pool.query(`select to_regclass('neon_auth."user"') as t`)).rows[0].t) await pool.query('delete from neon_auth."user" where lower(email) = lower($1)', [u.email])
  await pool.query('delete from verification where identifier like $1', [`%${u.email.replace(/[\\%_]/g, '\\$&')}`])
  await pool.query('delete from limits where key = $1', [`otp/${u.email.toLowerCase()}`])
  await pool.query('delete from limits where key = $1', [`try/${u.email.toLowerCase()}`])
  return c.json({ ok: true })
})
app.route('/api/me', me)

export default app
