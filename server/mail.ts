import { env } from './env'

export interface Mail { to: string; subject: string; text: string; html: string; headers?: Record<string, string> }
/** Without a mail key, development keeps messages here instead of sending them. */
export const outbox: Mail[] = []
export const mailReady = () => !!(env.resendKey && env.mailFrom) || process.env.DEV_MAIL === '1'

export async function sendMail(m: Mail) {
  if (process.env.DEV_MAIL === '1') { outbox.push(m); return }
  if (!env.resendKey || !env.mailFrom) throw new Error('Email is not set up')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.resendKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.mailFrom, to: m.to, subject: m.subject, text: m.text, html: m.html, headers: m.headers }),
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${(await res.text()).slice(0, 200)}`)
}

export const html = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const layout = (body: string, foot = '') => `<!doctype html><html><body style="margin:0;background:#ebece8;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#20262b">
<div style="max-width:480px;margin:0 auto;background:#f8f8f5;border:1px solid #20262b;padding:28px">
<p style="margin:0 0 22px;font-size:18px;font-weight:bold"><span style="display:inline-block;width:12px;height:12px;background:#ff5a2a;margin-right:9px"></span>CalPal</p>
${body}</div>${foot ? `<p style="max-width:480px;margin:16px auto 0;font-size:13px;color:#535b60">${foot}</p>` : ''}</body></html>`
