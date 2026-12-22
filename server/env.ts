const need = (k: string) => {
  const v = process.env[k]
  if (!v) throw new Error(`${k} is not set`)
  return v
}
export const env = {
  appUrl: need('APP_URL').replace(/\/$/, ''),
  databaseUrl: need('DATABASE_URL'),
  secret: need('BETTER_AUTH_SECRET'),
  tickSecret: process.env.TICK_SECRET,
  /** Set only on Neon, which strips this header from anyone else's requests. */
  trustNeonTrigger: process.env.TRUST_NEON_TRIGGER === '1',
  google: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } : null,
  resendKey: process.env.RESEND_API_KEY,
  mailFrom: process.env.MAIL_FROM,
  vapid: process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY } : null,
}
