import { AsyncLocalStorage } from 'node:async_hooks'
import { betterAuth } from 'better-auth'
import { emailOTP } from 'better-auth/plugins'
import { pool } from './db'
import { env } from './env'
import { layout, sendMail } from './mail'

/** The library sends codes in the background and swallows failures. This carries them back to the request. */
export const codeMail = new AsyncLocalStorage<{ failed: boolean }>()

export const auth = betterAuth({
  appName: 'CalPal',
  baseURL: env.appUrl,
  basePath: '/api/auth',
  secret: env.secret,
  database: pool,
  trustedOrigins: [env.appUrl],
  socialProviders: env.google ? { google: { ...env.google, prompt: 'select_account' } } : {},
  session: { expiresIn: 60 * 864e2, updateAge: 864e2 },
  rateLimit: { enabled: true, storage: 'database', window: 60, max: 60 },
  advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
  telemetry: { enabled: false },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: 'hashed',
      async sendVerificationOTP({ email, otp }) {
        const note = codeMail.getStore()
        await sendMail({
          to: email,
          subject: `${otp} is your CalPal code`,
          text: `Your CalPal sign-in code is ${otp}. It works for 10 minutes.\n\nIf you didn't ask for it, you can ignore this email.`,
          html: layout(`<p style="margin:0 0 14px;font-size:16px">Your sign-in code:</p><p style="margin:0 0 14px;font-size:36px;font-weight:bold;letter-spacing:6px">${otp}</p><p style="margin:0;font-size:14px;color:#535b60">It works for 10 minutes. If you didn't ask for it, you can ignore this email.</p>`),
        }).catch((e) => { console.error('code mail', (e as Error).message); if (note) note.failed = true })
      },
    }),
  ],
})
