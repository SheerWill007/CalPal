import { useEffect, useState } from 'react'
import { Copy, X } from 'lucide-react'
import {
  copy, deleteAccount, enterCode, feedUrl, saveName, sendCode, shareUrl, signOut, signOutOthers, syncNow, unsynced, useAccount, withGoogle, type Share,
} from '../lib/account'
import { api } from '../lib/api'
import { fmtShort } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { CloseButton, Dialog, Switch } from './bits'

const close = () => useUI.setState({ accountOpen: false })
const say = (e: unknown) => (e as Error).message

export function AccountPanel() {
  const state = useAccount((s) => s.state)
  return (
    <Dialog className={state === 'in' ? 'sheet' : 'sheet small'} label="Account" onClose={close}>
      <div className="sheet-in">
        <header><h2>{state === 'in' ? 'Account' : ''}</h2><CloseButton onClick={close} /></header>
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
    <div className="sign-in">
      <h3>{sent ? 'Check your email' : 'Sync your devices'}</h3>
      <p>{sent ? <>We sent a 6-digit code to <b>{email}</b>.</> : 'Sign in to keep your calendar the same on your phone and computer. No password needed.'}</p>
      {sent ? (
        <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void enter(code) }}>
          <input
            autoFocus className="code" aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code} disabled={busy}
            onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setCode(v); if (v.length === 6) void enter(v) }}
          />
          {error && <p className="bad" role="alert">{error}</p>}
          <button type="button" className="link" disabled={busy} onClick={() => attempt(() => sendCode(email.trim())).then((ok) => ok && useUI.getState().toast('New code sent'))}>Send a new code</button>
          <button type="button" className="link" onClick={() => { setSent(false); setError(''); setCode('') }}>Use a different email</button>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void attempt(() => sendCode(email.trim())).then(setSent) }}>
          <input type="email" aria-label="Email" autoFocus required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="bad" role="alert">{error}</p>}
          <button className="btn main big" disabled={busy}>{busy ? 'Sending' : 'Email me a code'}</button>
          {methods.google && <button type="button" className="btn big" disabled={busy} onClick={() => attempt(withGoogle)}>Continue with Google</button>}
        </form>
      )}
      <p className="quiet">You can keep using CalPal without signing in. <a href="/privacy.html" target="_blank" rel="noreferrer">Privacy</a></p>
    </div>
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

  const rename = () => act(async () => { if (name.trim() !== (user?.name ?? '')) { await saveName(name.trim()); toast('Name saved') } })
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
      <div className="who"><b>{user?.email}</b><span role="status" data-sync={sync}>{SYNC[sync]}</span></div>

      <h3>Google and Apple Calendar</h3>
      {feed && webcal ? (
        <>
          <LinkRow url={feedUrl(feed)} label="Calendar link" />
          <div className="actions">
            <a className="btn" href={webcal}>Add to Apple</a>
            <a className="btn" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer">Add to Google</a>
            <button className="btn" onClick={() => act(async () => { await api('/me/feed', 'DELETE'); setFeed(null) })}>Turn off</button>
          </div>
          <p className="quiet">Keep this link to yourself. It updates every few hours.</p>
        </>
      ) : <div className="list"><button disabled={!ready} onClick={newFeed}>See your tasks in another calendar</button></div>}

      <h3>Share</h3>
      <div className="list">
        <label><span>Show</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)}><option value="all">Everything</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
        <div><span>Hide titles</span><Switch label="Hide titles" on={detail === 'busy'} onChange={(v) => setDetail(v ? 'busy' : 'titles')} /></div>
        <button disabled={!ready} onClick={() => act(async () => {
          const s = await api<Share>('/me/shares', 'POST', { scope: scope === 'all' ? 'all' : 'project', target: scope === 'all' ? null : scope, detail })
          setShares([s, ...shares])
          await copy(shareUrl(s.token))
        })}>Copy a link</button>
      </div>
      <p className="quiet">People with the link can look, but not change anything. Notes and habits are never shown.</p>
      {shares.length > 0 && (
        <ul className="list">
          {shares.map((s) => (
            <li key={s.token}>
              <a href={shareUrl(s.token)} target="_blank" rel="noreferrer">{about(s)}</a>
              <button className="round" aria-label={`Copy link: ${about(s)}`} onClick={() => copy(shareUrl(s.token))}><Copy size={15} /></button>
              <button className="round" aria-label={`Stop sharing: ${about(s)}`} onClick={() => act(async () => { await api(`/me/shares/${s.token}`, 'DELETE'); setShares(shares.filter((x) => x !== s)); toast('That link no longer works') })}><X size={15} /></button>
            </li>
          ))}
        </ul>
      )}

      <h3>You</h3>
      <div className="list">
        <form onSubmit={(e) => { e.preventDefault(); void rename() }}><label><span>Name</span><input value={name} maxLength={80} placeholder="Shown on shared links" onChange={(e) => setName(e.target.value)} onBlur={rename} /></label></form>
        {methods.digest && <div><span>Morning email</span><Switch label="Morning email" on={settings.digest} onChange={(digest) => setSettings({ digest })} /></div>}
        {methods.digest && settings.digest && (
          <label><span>Send at</span><input type="time" value={`${String(Math.floor(settings.digestAt / 60)).padStart(2, '0')}:${String(settings.digestAt % 60).padStart(2, '0')}`}
            onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (e.target.value) setSettings({ digestAt: h * 60 + m }) }} /></label>
        )}
        <button onClick={leave}>{leaving ? 'Sign out anyway' : 'Sign out'}</button>
        <button onClick={() => act(async () => { await signOutOthers(); toast('Signed out on your other devices') })}>Sign out other devices</button>
        <button className="red" onClick={() => setErase('')}>Delete account</button>
      </div>
      {leaving > 0 && <p className="note">{leaving} {leaving === 1 ? 'change hasn’t' : 'changes haven’t'} synced yet and will be lost if you sign out now.</p>}
      {erase !== null && (
        <form className="note" onSubmit={(e) => { e.preventDefault(); void act(async () => { await deleteAccount(erase); close() }) }}>
          <label><p>This deletes your calendar and account for good. Type {user?.email} to confirm.</p>
            <input className="boxed" autoFocus autoComplete="off" value={erase} onChange={(e) => setErase(e.target.value)} /></label>
          <div className="actions"><button className="btn danger" disabled={erase.trim().toLowerCase() !== user?.email.toLowerCase()}>Delete for good</button><button type="button" className="btn" onClick={() => setErase(null)}>Cancel</button></div>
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
