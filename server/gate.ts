import { createHash, createHmac } from 'node:crypto'
import { tx } from './db'

/**
 * The scheduler runs every minute. Asking Postgres each time would keep it awake around the clock,
 * so the next moment that matters is also kept in a small stored file, which costs nothing to read.
 */
const { AWS_ENDPOINT_URL_S3: endpoint, AWS_ACCESS_KEY_ID: id, AWS_SECRET_ACCESS_KEY: secret, AWS_REGION: region = 'us-east-1', GATE_BUCKET: bucket } = process.env
const HOUR = 36e5
let memory = 0

async function s3(method: 'GET' | 'PUT', body = '') {
  const url = new URL(`${endpoint!.replace(/\/$/, '')}/${bucket}/next.txt`)
  const sha = (s: string) => createHash('sha256').update(s).digest('hex')
  const mac = (k: string | Buffer, s: string) => createHmac('sha256', k).update(s).digest()
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const day = now.slice(0, 8)
  const hash = sha(body)
  const scope = `${day}/${region}/s3/aws4_request`
  const canonical = `${method}\n${url.pathname}\n\nhost:${url.host}\nx-amz-content-sha256:${hash}\nx-amz-date:${now}\n\nhost;x-amz-content-sha256;x-amz-date\n${hash}`
  const key = mac(mac(mac(mac(`AWS4${secret}`, day), region), 's3'), 'aws4_request')
  const signature = createHmac('sha256', key).update(`AWS4-HMAC-SHA256\n${now}\n${scope}\n${sha(canonical)}`).digest('hex')
  return fetch(url, {
    method,
    headers: {
      'x-amz-content-sha256': hash, 'x-amz-date': now,
      authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    },
    ...(method === 'PUT' && { body }),
    signal: AbortSignal.timeout(5000),
  })
}
const stored = () => !!(endpoint && id && secret && bucket)

/** When to next wake the database. Zero, meaning now, whenever that is unknown. */
export async function readGate() {
  if (!stored()) return memory
  try {
    const res = await s3('GET')
    return res.ok ? Number(await res.text()) || 0 : 0
  } catch { return 0 }
}

/** Recomputes the gate. The lock keeps a sync and a scheduler run from overwriting each other. */
export async function setGate(now = Date.now()) {
  await tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(7202)')
    const { rows } = await c.query('select min(next_at) as at from calendars')
    // Never sleep past an hour, so a lost write can only ever delay things by that much.
    const at = Math.min(rows[0].at?.getTime() ?? Infinity, now + HOUR)
    memory = at
    if (stored()) {
      const res = await s3('PUT', String(at))
      if (!res.ok) console.error('gate write failed', res.status)
    }
  })
}
export const gateSoon = (at: number | null, now = Date.now()) => at !== null && at < now + HOUR
