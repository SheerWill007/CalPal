import pg from 'pg'
import { env } from './env'

/** `pg` already checks certificates fully for these modes, but logs a warning unless that is spelled out. */
export const strictSsl = (url: string) => url.replace(/\bsslmode=(?:prefer|require|verify-ca)\b/, 'sslmode=verify-full')

export const pool = new pg.Pool({ connectionString: strictSsl(env.databaseUrl), max: Number(process.env.DB_POOL ?? 5) })
export type Tx = pg.PoolClient

export async function tx<T>(fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const out = await fn(c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}

/** Counts an attempt and says whether it is still within the limit. */
export async function allow(key: string, max: number, minutes: number) {
  const { rows } = await pool.query(
    `insert into limits (key, hits, until) values ($1, 1, now() + make_interval(mins => $2))
     on conflict (key) do update set
       hits = case when limits.until < now() then 1 else limits.hits + 1 end,
       until = case when limits.until < now() then excluded.until else limits.until end
     returning hits`, [key, minutes])
  return rows[0].hits <= max
}
