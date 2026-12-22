import { readFileSync } from 'node:fs'
import { getMigrations } from 'better-auth/db/migration'
import type pg from 'pg'
import { auth } from './auth'
import { pool } from './db'

/** Safe to run again: it only adds what is missing. */
export async function migrate(db: pg.Pool = pool) {
  await (await getMigrations({ ...auth.options, database: db })).runMigrations()
  await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
}

if (process.argv[1]?.endsWith('migrate.ts')) {
  // Over the web port, because many networks block Postgres's own.
  const { Pool } = await import('@neondatabase/serverless')
  const db = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL }) as unknown as pg.Pool
  await migrate(db)
  const { rows } = await db.query(`select table_name from information_schema.tables where table_schema = 'public' order by 1`)
  await db.end()
  console.log(`Database is up to date: ${rows.map((r) => r.table_name).join(', ')}`)
  process.exit()
}
