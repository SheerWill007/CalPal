import { mailReady } from './mail'
import { env } from './env'

/** With no mail service of our own, Neon emails the sign-in code and checks it. We only use its answer. */
export const viaNeon = () => !mailReady() && !!process.env.NEON_AUTH_BASE_URL
export const canEmailCodes = () => mailReady() || viaNeon()

const ask = (path: string, body: object, cookie?: string) => fetch(process.env.NEON_AUTH_BASE_URL!.replace(/\/$/, '') + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: env.appUrl, ...(cookie && { cookie }) },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(15000),
})

export async function sendCode(email: string): Promise<'sent' | 'busy' | 'failed'> {
  const res = await ask('/email-otp/send-verification-otp', { email, type: 'sign-in' }).catch(() => null)
  if (res?.ok) return 'sent'
  console.error('code mail', res?.status, (await res?.text().catch(() => ''))?.slice(0, 200))
  return res?.status === 429 ? 'busy' : 'failed'
}

export async function codeIsRight(email: string, otp: string) {
  const res = await ask('/sign-in/email-otp', { email, otp })
  if (!res.ok) return false
  // That also opened a session over there, which nothing uses.
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  await ask('/sign-out', {}, cookie).catch(() => {})
  return true
}
