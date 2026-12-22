import { readFileSync } from 'node:fs'
import { getMigrations } from 'better-auth/db/migration'
import { auth } from './auth'
import { pool } from './db'

/** Safe to run again: it only adds what is missing. */
export async function migrate() {
  await (await getMigrations(auth.options)).runMigrations()
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
}
if (process.argv[1]?.endsWith('migrate.ts')) { await migrate(); await pool.end(); console.log('Database is up to date.') }
