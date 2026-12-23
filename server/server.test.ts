// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createECDH, randomBytes } from 'node:crypto'
import { generateVAPIDKeys } from 'web-push'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { blankTask } from '../src/lib/tasks'
import type { Prefs } from '../src/lib/types'

const APP = 'http://localhost:5188'
let app: typeof import('./app').default
let mail: typeof import('./mail')
let ticker: typeof import('./tick')
let pool: typeof import('./db').pool

beforeAll(async () => {
  const port = 20000 + Math.floor(Math.random() * 20000)
  await new PGLiteSocketServer({ db: await PGlite.create(), port, host: '127.0.0.1' }).start()
  const vapid = generateVAPIDKeys()
  Object.assign(process.env, {
    VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey,
    APP_URL: APP, DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`, DB_POOL: '1', DEV_MAIL: '1',
    BETTER_AUTH_SECRET: 'x'.repeat(40), TICK_SECRET: 'tick-secret',
  })
  const m = await import('./migrate')
  await m.migrate()
  await m.migrate() // must be repeatable
  app = (await import('./app')).default
  mail = await import('./mail')
  ticker = await import('./tick')
  pool = (await import('./db')).pool
}, 50000)

type Opt = { method?: string; body?: unknown; cookie?: string; headers?: Record<string, string> }
const call = (path: string, { method, body, cookie, headers }: Opt = {}) => app.request(APP + path, {
  method: method ?? (body ? 'POST' : 'GET'),
  headers: { origin: APP, 'x-forwarded-for': '10.0.0.1', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
  body: body ? JSON.stringify(body) : undefined,
})
async function signIn(email: string) {
  await pool.query('delete from "rateLimit"')
  const sent = await call('/api/auth/email-otp/send-verification-otp', { body: { email, type: 'sign-in' } })
  expect(sent.status).toBe(200)
  const otp = mail.outbox.at(-1)!.subject.slice(0, 6)
  const res = await call('/api/auth/sign-in/email-otp', { body: { email, otp } })
  expect(res.status).toBe(200)
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
}
const prefs = (p: Partial<Prefs> = {}): Prefs => ({ accent: 'orange', weekStart: 1, h24: true, lead: 0, digest: false, digestAt: 420, tz: 'Asia/Kolkata', goal: 3, planned: null, wrapped: null, unlocked: [], nudge: false, nudgeAt: 1200, ...p })
const sync = async (cookie: string, cursor: number, changes: object[] = []) => (await call('/api/me/sync', { cookie, body: { cursor, changes } })).json()
const put = (kind: string, id: string, data: object | null, base = 0) => ({ kind, id, data, base })
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc'

it('asks for full certificate checks, and leaves other addresses alone', async () => {
  const { strictSsl } = await import('./db')
  expect(strictSsl('postgres://u:p@h/db?sslmode=require&channel_binding=require')).toBe('postgres://u:p@h/db?sslmode=verify-full&channel_binding=require')
  expect(strictSsl('postgres://u:p@127.0.0.1:1/db')).toBe('postgres://u:p@127.0.0.1:1/db')
})

describe('sign-in', () => {
  it('refuses strangers, wrong codes and other sites', async () => {
    expect((await call('/api/me/links')).status).toBe(401)
    await call('/api/auth/email-otp/send-verification-otp', { body: { email: 'w@example.com', type: 'sign-in' } })
    const right = mail.outbox.at(-1)!.subject.slice(0, 6)
    expect((await call('/api/auth/sign-in/email-otp', { body: { email: 'w@example.com', otp: right === '000000' ? '111111' : '000000' } })).status).toBeGreaterThanOrEqual(400)
    const cookie = await signIn('a@example.com')
    expect((await call('/api/me/feed', { method: 'POST', cookie, headers: { origin: 'https://evil.example' } })).status).toBe(403)
  })
  it('limits codes per address', async () => {
    let last = 200
    for (let i = 0; i < 6; i++) { await pool.query('delete from "rateLimit"'); last = (await call('/api/auth/email-otp/send-verification-otp', { body: { email: 'many@example.com', type: 'sign-in' } })).status }
    expect(last).toBe(429)
    expect(mail.outbox.filter((m) => m.to === 'many@example.com')).toHaveLength(5)
  })
})

it('signs in with codes Neon sends when there is no mail service', async () => {
  process.env.DEV_MAIL = ''
  process.env.NEON_AUTH_BASE_URL = 'https://auth.neon.test/neondb/auth'
  const neon = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const b = JSON.parse(String(init?.body))
    const bad = String(url).endsWith('/sign-in/email-otp') && b.otp !== '123456'
    return new Response('{}', { status: bad ? 400 : 200, headers: { 'set-cookie': 'there=1; Path=/' } })
  })
  try {
    await pool.query('delete from "rateLimit"')
    expect(await (await call('/api/config')).json()).toMatchObject({ email: true, digest: false })
    const email = 'neon@example.com'
    expect((await call('/api/auth/email-otp/send-verification-otp', { body: { email } })).status).toBe(200)
    expect(new Headers(neon.mock.calls[0][1]?.headers).get('origin')).toBe(APP)
    expect((await call('/api/auth/sign-in/email-otp', { body: { email, otp: '000000' } })).status).toBe(400)
    const res = await call('/api/auth/sign-in/email-otp', { body: { email, otp: '123456' } })
    expect(res.status).toBe(200)
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
    expect((await call('/api/me/links', { cookie })).status).toBe(200)
  } finally {
    neon.mockRestore()
    process.env.DEV_MAIL = '1'
    delete process.env.NEON_AUTH_BASE_URL
  }
})

describe('sync', () => {
  it('shares changes between devices and hands back conflicts', async () => {
    const c = await signIn('sync@example.com')
    const t = blankTask({ id: 't1', title: 'First', date: '2026-12-22' })
    const a = await sync(c, 0, [put('task', 't1', t)])
    expect(a).toMatchObject({ cursor: 1, applied: [{ id: 't1', rev: 1 }], changes: [] })
    expect((await sync(c, 0)).changes[0].data.title).toBe('First')
    // two devices edit revision 1; the second is refused and gets the newer version
    await sync(c, 1, [put('task', 't1', { ...t, title: 'Phone' }, 1)])
    const late = await sync(c, 1, [put('task', 't1', { ...t, title: 'Laptop' }, 1)])
    expect(late.applied).toEqual([])
    expect(late.changes).toMatchObject([{ id: 't1', rev: 2, data: { title: 'Phone' } }])
    const gone = await sync(c, 2, [put('task', 't1', null, 2)])
    expect(gone.applied).toHaveLength(1)
    expect((await sync(c, 2)).changes).toMatchObject([{ id: 't1', data: null }])
  })
  it('rejects malformed records but keeps good ones, and drops unknown fields', async () => {
    const c = await signIn('bad@example.com')
    const r = await sync(c, 0, [put('task', 'x', { title: 'no shape' }), put('note', '2026-12-22', { text: 'ok', extra: 1 })])
    expect(r.rejected).toEqual([{ kind: 'task', id: 'x' }])
    expect((await sync(c, 0)).changes).toMatchObject([{ data: { text: 'ok' } }])
    expect((await sync(c, 0)).changes[0].data.extra).toBeUndefined()
  })
  it('keeps people apart', async () => {
    const a = await signIn('one@example.com')
    const b = await signIn('two@example.com')
    await sync(a, 0, [put('note', '2026-12-22', { text: 'private' })])
    expect((await sync(b, 0)).changes).toEqual([])
  })
})

describe('reminders', () => {
  it('really encrypts and sends, not just in mocks', async () => {
    const device = createECDH('prime256v1')
    const sub = { endpoint: 'https://127.0.0.1:1/x', p256dh: device.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') }
    // Nothing listens there, so getting as far as the connection proves the rest worked.
    await expect(ticker.sender.push(sub, { title: 'a', body: 'b', url: '/', tag: 't' })).rejects.toThrow(/ECONNREFUSED/)
  })
  it('sends each once, on time, and forgets dead devices', async () => {
    const push = vi.spyOn(ticker.sender, 'push').mockResolvedValue('ok')
    const c = await signIn('push@example.com')
    const at = Date.now() + 5 * 6e4
    const local = new Date(at + 5.5 * 36e5).toISOString()
    const [h, m] = local.slice(11, 16).split(':').map(Number)
    await sync(c, 0, [put('prefs', 'prefs', prefs()), put('task', 'soon', blankTask({ id: 'soon', title: 'Call the supplier', date: local.slice(0, 10), time: h * 60 + m }))])
    expect((await call('/api/me/push', { cookie: c, body: { endpoint: 'https://internal.example/x', keys: { p256dh: 'a', auth: 'b' } } })).status).toBe(400)
    expect((await call('/api/me/push', { cookie: c, body: { endpoint: ENDPOINT, keys: { p256dh: 'a', auth: 'b' } } })).status).toBe(200)

    const due = Math.floor(at / 6e4) * 6e4
    expect(await ticker.tick(due - 6e4)).toEqual({ slept: true, sent: 0 }) // the database is left asleep
    expect(await ticker.tick(due)).toEqual({ slept: false, sent: 1 })
    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ endpoint: ENDPOINT }), expect.objectContaining({ title: 'Call the supplier' }))
    await pool.query(`update calendars set next_at = $1, checked_at = $2`, [new Date(due), new Date(due - 6e4)])
    const { setGate } = await import('./gate')
    await setGate(due - 36e5)
    expect((await ticker.tick(due)).sent).toBe(0) // a retried run stays quiet

    push.mockResolvedValue('gone')
    await call('/api/me/push/test', { method: 'POST', cookie: c })
    expect((await pool.query('select 1 from push_subs')).rowCount).toBe(0)
  })
  it('nudges once in the evening, and not when something is done', async () => {
    const push = vi.spyOn(ticker.sender, 'push').mockResolvedValue('ok')
    push.mockClear()
    const soon = Date.now() + 3 * 6e4
    const local = new Date(soon + 5.5 * 36e5).toISOString()
    const nudgeAt = +local.slice(11, 13) * 60 + +local.slice(14, 16)
    const day = local.slice(0, 10)
    for (const [who, days] of [['quiet', []], ['busy', [day]]] as const) {
      const c = await signIn(`${who}@example.com`)
      await sync(c, 0, [put('prefs', 'prefs', prefs({ nudge: true, nudgeAt })), put('habit', 'h', { id: 'h', name: 'Read', days, pos: 0 })])
      await call('/api/me/push', { cookie: c, body: { endpoint: `${ENDPOINT}-${who}`, keys: { p256dh: 'a', auth: 'b' } } })
    }
    await ticker.tick(soon)
    expect(push.mock.calls.map(([s, p]) => [s.endpoint, p.title])).toEqual([[`${ENDPOINT}-quiet`, 'Your site is quiet today']])
    await pool.query('delete from push_subs')
    push.mockRestore()
  })
  it('emails the morning plan and honours one-click unsubscribe', async () => {
    const c = await signIn('mail@example.com')
    const soon = Date.now() + 3 * 6e4
    const local = new Date(soon + 5.5 * 36e5).toISOString()
    const digestAt = +local.slice(11, 13) * 60 + +local.slice(14, 16)
    await sync(c, 0, [put('prefs', 'prefs', prefs({ digest: true, digestAt })), put('task', 'a', blankTask({ id: 'a', title: 'Fix <b>roof</b>', date: local.slice(0, 10) }))])
    await ticker.tick(soon)
    const m = mail.outbox.at(-1)!
    expect(m.to).toBe('mail@example.com')
    expect(m.text).toContain('Fix <b>roof</b>')
    expect(m.html).not.toContain('<b>roof')
    const url = new URL(m.headers!['List-Unsubscribe'].slice(1, -1))
    expect((await call(url.pathname + url.search.replace(/.$/, (x) => (x === 'A' ? 'B' : 'A')), { method: 'POST' })).status).toBe(400)
    expect((await call(url.pathname + url.search, { method: 'POST' })).status).toBe(200)
    expect((await sync(c, 2)).changes).toMatchObject([{ kind: 'prefs', data: { digest: false } }])
  })
  it('keeps the scheduler private', async () => {
    expect((await call('/api/tick', { method: 'POST' })).status).toBe(401)
    expect((await call('/api/tick', { method: 'POST', headers: { 'x-neon-trigger-invocation-id': 'fake' } })).status).toBe(401)
    expect((await call('/api/tick', { method: 'POST', headers: { authorization: 'Bearer tick-secret' } })).status).toBe(200)
  })
})

describe('links', () => {
  it('shares only what was chosen', async () => {
    const c = await signIn('share@example.com')
    const day = new Date().toISOString().slice(0, 10)
    await sync(c, 0, [
      put('project', 'p', { id: 'p', name: 'Studio', hatch: 'diag', pos: 0 }), put('note', day, { text: 'SECRET' }),
      put('task', 'a', blankTask({ id: 'a', title: 'Site visit', notes: 'SECRET', date: day, time: 600, project: 'p', steps: [{ id: 's', text: 'SECRET', done: false }] })),
      put('task', 'b', blankTask({ id: 'b', title: 'Dentist', date: day, time: 700 })),
    ])
    const link = async (b: object) => (await (await call('/api/me/shares', { cookie: c, body: b })).json()).token
    const get = async (t: string) => { const r = await call(`/api/public/${t}`); const text = await r.text(); expect(text).not.toContain('SECRET'); expect(text).not.toContain('share@example.com'); return { status: r.status, ...JSON.parse(text) } }
    const project = await link({ scope: 'project', target: 'p', detail: 'titles' })
    expect((await get(project)).tasks.map((t: { title: string }) => t.title)).toEqual(['Site visit'])
    const busy = await get(await link({ scope: 'all', target: null, detail: 'busy' }))
    expect(busy.tasks.map((t: { title: string }) => t.title)).toEqual(['Busy', 'Busy'])
    expect(JSON.stringify(busy)).not.toContain('Studio')
    expect((await get(await link({ scope: 'day', target: day, detail: 'titles' }))).tasks).toHaveLength(2)
    await call(`/api/me/shares/${project}`, { method: 'DELETE', cookie: await signIn('thief@example.com') })
    expect((await get(project)).status).toBe(200) // someone else can't remove it
    await call(`/api/me/shares/${project}`, { method: 'DELETE', cookie: c })
    expect((await get(project)).status).toBe(404)
  })
  it('serves a live calendar until the link is replaced', async () => {
    const c = await signIn('feed@example.com')
    await sync(c, 0, [put('prefs', 'prefs', prefs()), put('task', 'a', blankTask({ id: 'a', title: 'Swim', date: '2026-12-24', time: 420, repeat: 'weekly' }))])
    const { feed } = await (await call('/api/me/feed', { method: 'POST', cookie: c })).json()
    const r = await call(`/api/cal/${feed}.ics`)
    expect(r.headers.get('content-type')).toContain('text/calendar')
    expect(await r.text()).toContain('DTSTART;TZID=Asia/Kolkata:20261224T070000')
    expect((await call(`/api/cal/${feed}.ics`, { headers: { 'if-none-match': r.headers.get('etag')! } })).status).toBe(304)
    await call('/api/me/feed', { method: 'POST', cookie: c })
    expect((await call(`/api/cal/${feed}.ics`)).status).toBe(404)
  })
})

it('deletes an account completely', async () => {
  const c = await signIn('bye@example.com')
  await sync(c, 0, [put('note', '2026-12-22', { text: 'x' })])
  await call('/api/me/feed', { method: 'POST', cookie: c })
  const id = (await pool.query(`select id from "user" where email = 'bye@example.com'`)).rows[0].id
  expect((await call('/api/me/account', { method: 'DELETE', cookie: c, body: { email: 'other@example.com' } })).status).toBe(400)
  expect((await call('/api/me/account', { method: 'DELETE', cookie: c, body: { email: 'bye@example.com' } })).status).toBe(200)
  for (const t of ['calendars', 'items', 'shares', 'push_subs', 'sent']) expect((await pool.query(`select 1 from ${t} where user_id = $1`, [id])).rowCount).toBe(0)
  expect((await pool.query('select 1 from session where "userId" = $1', [id])).rowCount).toBe(0)
  expect((await call('/api/me/links', { cookie: c })).status).toBe(401)
})
