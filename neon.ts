import { defineConfig } from '@neon/config/v1'

const secret = (k: string) => ({ value: process.env[k], required: true as const })
const optional = (k: string) => ({ value: process.env[k], required: false as const, onUndefined: 'skip' as const })

/** The server on Neon. `npm run deploy:api` applies this, with secrets read from .env.production. */
export default defineConfig({
  auth: true, // emails sign-in codes until RESEND_API_KEY is set
  buckets: { calpal: { access: 'private' } },
  functions: {
    api: {
      name: 'CalPal API',
      source: './server/index.ts',
      env: {
        APP_URL: { value: process.env.APP_URL, required: true, type: 'config' },
        BETTER_AUTH_SECRET: secret('BETTER_AUTH_SECRET'),
        VAPID_PUBLIC_KEY: secret('VAPID_PUBLIC_KEY'),
        VAPID_PRIVATE_KEY: secret('VAPID_PRIVATE_KEY'),
        TRUST_NEON_TRIGGER: '1',
        GATE_BUCKET: 'calpal',
        // Left as they are when missing here, so they can also be set in the Neon console.
        RESEND_API_KEY: optional('RESEND_API_KEY'),
        MAIL_FROM: optional('MAIL_FROM'),
        GOOGLE_CLIENT_ID: optional('GOOGLE_CLIENT_ID'),
        GOOGLE_CLIENT_SECRET: optional('GOOGLE_CLIENT_SECRET'),
      },
    },
  },
  triggers: { reminders: { type: 'schedule', function: 'api', cron: '* * * * *', functionPath: '/api/tick' } },
})
