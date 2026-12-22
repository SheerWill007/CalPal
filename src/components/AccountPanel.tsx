import { useEffect, useState } from 'react'
import { Copy, Trash2 } from 'lucide-react'
import {
  copy, deleteAccount, enterCode, feedUrl, saveName, sendCode, shareUrl, signOut, signOutOthers, syncNow, unsynced, useAccount, withGoogle, type Share,
} from '../lib/account'
import { api } from '../lib/api'
import { fmtShort } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { CloseButton, Dialog, Seg } from './bits'

const close = () => useUI.setState({ accountOpen: false })
const say = (e: unknown) => (e as Error).message

export function AccountPanel() {
  const state = useAccount((s) => s.state)
  return (
    <Dialog className="sheet" label="Account" onClose={close}>
      <div className="sheet-in">
        <header><h2>{state === 'in' ? 'Account' : 'Sign in'}</h2><CloseButton onClick={close} /></header>
        <div className="sheet-body">{state === 'in' ? <Account /> : <SignIn />}</div>
      </div>
    </Dialog>
  )
}

function SignIn() {
  const { methods, user } = useAccount()
  const [email, setEmail] = useState(user?.email ?? '')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const attempt = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try { await fn(); return true } catch (e) { setError(say(e)); return false } finally { setBusy(false) }
  }
  const enter = (otp: string) => attempt(() => enterCode(email.trim(), otp)).then((ok) => {
    if (ok) useUI.getState().toast('Signed in. Your calendar now syncs.')
    else setCode('')
  })

  return (
    <>
      <p className="lede">Keep one calendar on all your devices, and get reminders when CalPal is closed.</p>
      {methods.google && <button className="btn big" disabled={busy} onClick={() => attempt(withGoogle)}>Continue with Google</button>}
      {methods.email && (sent ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void enter(code) }}>
          <label className="field"><span>Code sent to {email}</span>
            <input
              autoFocus className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code} disabled={busy}
              onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setCode(v); if (v.length === 6) void enter(v) }}
            />
          </label>
          {error && <p className="bad" role="alert">{error}</p>}
          <div className="actions">
            <button className="btn solid" disabled={busy || code.length < 6}>Sign in</button>
            <button type="button" className="btn" disabled={busy} onClick={() => attempt(() => sendCode(email.trim())).then((ok) => ok && useUI.getState().toast('New code sent'))}>Send a new code</button>
            <button type="button" className="btn" onClick={() => { setSent(false); setError(''); setCode('') }}>Change email</button>
          </div>
        </form>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void attempt(() => sendCode(email.trim())).then(setSent) }}>
          <label className="field"><span>Email</span>
            <input type="email" autoFocus required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <p className="bad" role="alert">{error}</p>}
          <button className="btn solid big" disabled={busy}>{busy ? 'Sending' : 'Email me a code'}</button>
        </form>
      ))}
      {!methods.email && !methods.google && <p className="note">Signing in isn’t set up on this server yet.</p>}
      <p className="quiet">New here? The same step creates your account. Tasks already on this device come with you. <a href="/privacy.html" target="_blank" rel="noreferrer">Privacy</a></p>
    </>
  )
}

const SYNC = { idle: 'Everything is synced', busy: 'Syncing', offline: 'Offline. Changes sync when you’re back.', error: 'Couldn’t sync. Trying again shortly.' }

function Account() {
  const { user, sync, methods } = useAccount()
  const { settings, setSettings, projects } = useStore()
  const toast = useUI((u) => u.toast)
  const [name, setName] = useState(user?.name ?? '')
  const [feed, setFeed] = useState<string | null>(null)
  const [shares, setShares] = useState<Share[]>([])
  const [ready, setReady] = useState(false)
  const [scope, setScope] = useState('all')
  const [detail, setDetail] = useState<Share['detail']>('titles')
  const [leaving, setLeaving] = useState(0)
  const [erase, setErase] = useState<string | null>(null)
  const act = async (fn: () => Promise<unknown>) => { try { await fn() } catch (e) { toast(say(e)) } }

  useEffect(() => {
    api<{ feed: string | null; shares: Share[] }>('/me/links').then((r) => { setFeed(r.feed); setShares(r.shares); setReady(true) }).catch(() => {})
  }, [])

  const newFeed = () => act(async () => setFeed((await api<{ feed: string }>('/me/feed', 'POST', {})).feed))
  const leave = () => act(async () => {
    await syncNow()
    const left = unsynced()
    if (left && !leaving) { setLeaving(left); return }
    await signOut()
    close()
  })
  const about = (s: Share) => `${s.scope === 'all' ? 'Everything' : s.scope === 'day' ? fmtShort(s.target!) : projects.find((p) => p.id === s.target)?.name ?? 'A deleted project'}, ${s.detail === 'busy' ? 'busy times only' : 'titles and times'}`
  const webcal = feed && feedUrl(feed).replace(/^https?/, 'webcal')

  return (
    <>
      <div className="who">
        <b>{user?.email}</b>
        <span role="status" data-sync={sync}>{SYNC[sync]}</span>
      </div>
      <form className="field" onSubmit={(e) => { e.preventDefault(); void act(async () => { await saveName(name.trim()); toast('Name saved') }) }}>
        <span>Your name, shown on links you share</span>
        <div className="join"><input value={name} maxLength={80} aria-label="Your name" onChange={(e) => setName(e.target.value)} /><button className="btn" disabled={name.trim() === (user?.name ?? '')}>Save</button></div>
      </form>

      {methods.email && (
        <>
          <h3>Morning email</h3>
          <div className="opt"><span>Send me the day’s plan</span><Seg label="Morning email" value={settings.digest} options={[[true, 'On'], [false, 'Off']]} onChange={(digest) => setSettings({ digest })} /></div>
          {settings.digest && (
            <label className="opt"><span>At<small>{settings.tz.replace(/_/g, ' ')} time</small></span>
              <input type="time" className="short" value={`${String(Math.floor(settings.digestAt / 60)).padStart(2, '0')}:${String(settings.digestAt % 60).padStart(2, '0')}`}
                onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (e.target.value) setSettings({ digestAt: h * 60 + m }) }} />
            </label>
          )}
        </>
      )}

      <h3>Google and Apple Calendar</h3>
      <p className="quiet">A private link that keeps your tasks up to date in another calendar. Apple checks about once an hour, Google a few times a day.</p>
      {feed && webcal ? (
        <>
          <LinkRow url={feedUrl(feed)} label="Calendar link" />
          <div className="actions">
            <a className="btn" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer">Add to Google</a>
            <a className="btn" href={webcal}>Add to Apple</a>
            <button className="btn" onClick={() => act(async () => { await newFeed(); toast('New link made. The old one has stopped working.') })}>Replace link</button>
            <button className="btn" onClick={() => act(async () => { await api('/me/feed', 'DELETE'); setFeed(null) })}>Turn off</button>
          </div>
        </>
      ) : <button className="btn start" disabled={!ready} onClick={newFeed}>Create calendar link</button>}

      <h3>Share with someone</h3>
      <p className="quiet">Anyone with the link can look, but not change anything. Notes, steps and habits are never included.</p>
      <div className="fields">
        <label className="field"><span>What</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">Everything</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="field"><span>They see</span>
          <select value={detail} onChange={(e) => setDetail(e.target.value as Share['detail'])}>
            <option value="titles">Titles and times</option><option value="busy">Busy times only</option>
          </select>
        </label>
      </div>
      <button className="btn start" disabled={!ready} onClick={() => act(async () => {
        const s = await api<Share>('/me/shares', 'POST', { scope: scope === 'all' ? 'all' : 'project', target: scope === 'all' ? null : scope, detail })
        setShares([s, ...shares])
        await copy(shareUrl(s.token))
      })}>Create and copy link</button>
      {shares.length > 0 && (
        <ul className="edit-list">
          {shares.map((s) => (
            <li key={s.token}>
              <a href={shareUrl(s.token)} target="_blank" rel="noreferrer">{about(s)}</a>
              <button className="icon" aria-label={`Copy link: ${about(s)}`} onClick={() => copy(shareUrl(s.token))}><Copy size={15} /></button>
              <button className="icon" aria-label={`Stop sharing: ${about(s)}`} onClick={() => act(async () => { await api(`/me/shares/${s.token}`, 'DELETE'); setShares(shares.filter((x) => x !== s)); toast('That link no longer works') })}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}

      <h3>Sign out</h3>
      {leaving > 0 && <p className="note">{leaving} {leaving === 1 ? 'change hasn’t' : 'changes haven’t'} synced yet and will be lost if you sign out now.</p>}
      <div className="actions">
        <button className="btn" onClick={leave}>{leaving ? 'Sign out anyway' : 'Sign out'}</button>
        <button className="btn" onClick={() => act(async () => { await signOutOthers(); toast('Signed out on every other device') })}>Sign out other devices</button>
      </div>
      <p className="quiet">Signing out clears this device. Your calendar stays in your account.</p>

      <h3>Delete account</h3>
      {erase === null ? <button className="btn start" onClick={() => setErase('')}>Delete my account</button> : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void act(async () => { await deleteAccount(erase); close() }) }}>
          <label className="field"><span>This deletes your calendar, links and account for good. Type {user?.email} to confirm.</span>
            <input autoFocus autoComplete="off" value={erase} onChange={(e) => setErase(e.target.value)} />
          </label>
          <div className="actions">
            <button className="btn solid" disabled={erase.trim().toLowerCase() !== user?.email.toLowerCase()}>Delete for good</button>
            <button type="button" className="btn" onClick={() => setErase(null)}>Keep my account</button>
          </div>
        </form>
      )}
    </>
  )
}

function LinkRow({ url, label }: { url: string; label: string }) {
  return (
    <div className="join">
      <input readOnly value={url} aria-label={label} onFocus={(e) => e.target.select()} />
      <button className="btn" onClick={() => copy(url)}>Copy</button>
    </div>
  )
}
