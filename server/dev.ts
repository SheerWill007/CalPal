import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { generateVAPIDKeys } from 'web-push'

/** The whole backend on this machine: a real Postgres in a folder, and emails printed instead of sent. */
const dir = '.data'
mkdirSync(dir, { recursive: true })
const file = `${dir}/dev-keys.json`
if (!existsSync(file)) writeFileSync(file, JSON.stringify({ secret: randomBytes(32).toString('hex'), vapid: generateVAPIDKeys() }))
const keys = JSON.parse(readFileSync(file, 'utf8'))
const port = Number(process.env.API_PORT ?? 8787)
const dbPort = port + 1

const db = await PGlite.create(process.env.DEV_DB === 'memory' ? undefined : `${dir}/pg`)
await new PGLiteSocketServer({ db, port: dbPort, host: '127.0.0.1' }).start()

Object.assign(process.env, {
  APP_URL: process.env.APP_URL ?? 'http://localhost:5188',
  DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${dbPort}/postgres`,
  DB_POOL: '1', DEV_MAIL: '1', BETTER_AUTH_SECRET: keys.secret, TICK_SECRET: 'dev',
  VAPID_PUBLIC_KEY: keys.vapid.publicKey, VAPID_PRIVATE_KEY: keys.vapid.privateKey,
})
const { migrate } = await import('./migrate')
await migrate()
const { default: app } = await import('./app')
const { outbox } = await import('./mail')
const { tick } = await import('./tick')
const { serve } = await import('@hono/node-server')

let printed = 0
setInterval(() => { for (; printed < outbox.length; printed++) console.log(`\n  Email to ${outbox[printed].to}\n  ${outbox[printed].subject}\n`) }, 300)
setInterval(() => tick().catch((e) => console.error('tick', e)), 15000)
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`API on http://127.0.0.1:${port}. Sign-in codes appear here.`))
