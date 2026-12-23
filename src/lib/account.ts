import { create } from 'zustand'
import { api, ApiError } from './api'
import { fmtInline, today } from './date'
import { canon, fromRecords, merge, toRecords, type Json, type Kind } from './records'
import { sharedToken, useStore, useUI } from './store'
import { starterBlueprints, starterProjects } from './sample'
import { localTz } from './tz'

export interface User { id: string; email: string; name: string }
interface Account {
  /** `none`: this copy of CalPal has no server behind it */
  state: 'checking' | 'none' | 'out' | 'in'
  user: User | null
  methods: { email: boolean; digest: boolean; google: boolean; push: string | null }
  sync: 'idle' | 'busy' | 'offline' | 'error'
  /** this device receives reminders from the server */
  push: boolean
}
export const useAccount = create<Account>()(() => ({
  state: 'checking', user: null, methods: { email: false, digest: false, google: false, push: null }, sync: 'idle', push: false,
}))
const set = useAccount.setState

// ── What the server last told us, kept so edits can be compared with it ──

interface Memo { user: User; cursor: number; shadow: Record<string, { rev: number; data: Json | null }> }
const MEMO = 'calpal-sync'
const readMemo = (): Memo | null => { try { return JSON.parse(localStorage.getItem(MEMO) ?? 'null') } catch { return null } }
const writeMemo = (m: Memo) => localStorage.setItem(MEMO, JSON.stringify(m))
const records = () => { const s = useStore.getState(); return toRecords(s, s.settings) }

type Edit = { kind: Kind; id: string; base: number; data: Json | null }
function pending(m: Memo): Edit[] {
  const mine = records()
  const out: Edit[] = []
  const add = (key: string, base: number, data: Json | null) => {
    const cut = key.indexOf('/')
    out.push({ kind: key.slice(0, cut) as Kind, id: key.slice(cut + 1), base, data })
  }
  for (const [k, v] of mine) {
    const s = m.shadow[k]
    if (!s?.data || canon(s.data) !== canon(v)) add(k, s?.rev ?? 0, v)
  }
  for (const [k, s] of Object.entries(m.shadow)) if (s.data && !mine.has(k)) add(k, s.rev, null)
  return out
}
export const unsynced = () => { const m = readMemo(); return m ? pending(m).length : 0 }

interface Reply {
  cursor: number
  applied: { kind: Kind; id: string; rev: number }[]
  rejected: { kind: Kind; id: string }[]
  changes: { kind: Kind; id: string; rev: number; data: Json | null }[]
}

/** True while writing what the server sent, which needs no sync of its own. */
let receiving = false

async function exchange() {
  for (let round = 0; round < 60; round++) {
    const m = readMemo()
    if (!m || useStore.getState().sample) return
    const edits = pending(m).slice(0, 300)
    const reply = await api<Reply>('/me/sync', 'POST', { cursor: m.cursor, changes: edits })
    if (readMemo()?.user.id !== m.user.id) return // signed out meanwhile

    const sent = new Map(edits.map((e) => [`${e.kind}/${e.id}`, e]))
    for (const a of reply.applied) { const k = `${a.kind}/${a.id}`; m.shadow[k] = { rev: a.rev, data: sent.get(k)!.data } }
    // Refused as invalid: leave it here, and don't offer it again until it changes.
    for (const r of reply.rejected) { const k = `${r.kind}/${r.id}`; m.shadow[k] = { rev: sent.get(k)!.base, data: sent.get(k)!.data } }

    const mine = records()
    let touched = false
    for (const c of reply.changes) {
      const k = `${c.kind}/${c.id}`
      const base = m.shadow[k]?.data ?? null
      const local = mine.get(k) ?? null
      m.shadow[k] = { rev: c.rev, data: c.data }
      if (canon(local) === canon(c.data)) continue
      const edited = canon(local) !== canon(base)
      // Deleting loses to editing, so nobody's work vanishes. The exception is a record this
      // device never synced, such as a starter project the person removed elsewhere.
      if (c.data === null) { if (edited && base) continue; mine.delete(k) }
      else mine.set(k, local && edited ? merge(base, local, c.data) : c.data)
      touched = true
    }
    if (touched) {
      const { prefs, ...data } = fromRecords(mine)
      receiving = true
      useStore.setState((s) => ({ ...data, settings: { ...s.settings, ...prefs } }))
      receiving = false
    }
    writeMemo({ ...m, cursor: reply.cursor })
    if (!edits.length && !reply.changes.length) return
  }
}

let running: Promise<void> | null = null
let again = false
export function syncNow(): Promise<void> {
  if (useAccount.getState().state !== 'in') return Promise.resolve()
  if (running) { again = true; return running }
  set({ sync: 'busy' })
  const work = () => exchange()
  running = (navigator.locks ? navigator.locks.request('calpal-sync', work) : work())
    .then(() => set({ sync: 'idle' }))
    .catch((e) => {
      if (e instanceof ApiError && e.status === 401) {
        set({ state: 'out', sync: 'idle' })
        useUI.getState().toast('You’ve been signed out. Sign in to keep syncing.')
      } else set({ sync: e instanceof ApiError && e.status === 0 ? 'offline' : 'error' })
    })
    .finally(() => { running = null; if (again) { again = false; void syncNow() } })
  return running
}

let timer = 0
const soon = (ms = 1200) => { clearTimeout(timer); timer = window.setTimeout(syncNow, ms) }

// ── Signing in and out ──

function enter(user: User) {
  const memo = readMemo()
  if (memo?.user.id !== user.id) {
    // Another account's calendar must not end up in this one.
    if (memo) useStore.getState().replaceAll({ tasks: [], projects: starterProjects, habits: [], sessions: [], notes: {}, blueprints: starterBlueprints })
    writeMemo({ user, cursor: 0, shadow: {} })
  }
  const s = useStore.getState()
  if (s.sample) { s.clearSample(); useUI.setState({ toasts: [] }) }
  set({ state: 'in', user })
  if (s.settings.tz !== localTz()) s.setSettings({ tz: localTz() })
  void syncNow()
  void refreshPush()
}

export async function startAccount() {
  if (sharedToken) return
  useStore.subscribe((s, p) => {
    if (!receiving && useAccount.getState().state === 'in' && (s.tasks !== p.tasks || s.projects !== p.projects || s.habits !== p.habits || s.sessions !== p.sessions || s.notes !== p.notes || s.blueprints !== p.blueprints || s.settings !== p.settings)) soon()
  })
  window.addEventListener('online', () => soon(0))
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(0) })
  setInterval(() => { if (!document.hidden) soon(0) }, 60000)
  navigator.serviceWorker?.addEventListener('message', (e) => { if (typeof e.data?.go === 'string') location.hash = e.data.go })

  const memo = readMemo()
  try {
    const methods = await api<Account['methods'] | null>('/config')
    if (!methods || typeof methods.google !== 'boolean') throw new ApiError('', 404)
    set({ methods })
    const s = await api<{ user: User } | null>('/auth/get-session')
    if (s?.user) enter(s.user)
    // No way to sign in yet: don't offer a door that doesn't open.
    else set({ state: methods.email || methods.google ? 'out' : 'none', user: memo?.user ?? null })
  } catch (e) {
    // Offline with an account: carry on, and sync when the connection is back.
    if (memo && (e as ApiError).status !== 404) { set({ state: 'in', user: memo.user, sync: 'offline' }) }
    else set({ state: 'none' })
  }
}

export const sendCode = (email: string) => api('/auth/email-otp/send-verification-otp', 'POST', { email, type: 'sign-in' })
export async function enterCode(email: string, otp: string) {
  const r = await api<{ user: User }>('/auth/sign-in/email-otp', 'POST', { email, otp })
  enter(r.user)
}
export async function withGoogle() {
  const r = await api<{ url: string }>('/auth/sign-in/social', 'POST', { provider: 'google', callbackURL: `${location.origin}/${location.hash}` })
  location.href = r.url
}

function forget() {
  localStorage.removeItem(MEMO)
  set({ state: 'out', user: null, push: false })
  useStore.getState().setSettings({ notify: false })
  useStore.getState().replaceAll({ tasks: [], projects: starterProjects, habits: [], sessions: [], notes: {}, blueprints: starterBlueprints })
}
/** Leaves nothing behind on this device. Everything stays in the account. */
export async function signOut() {
  await disablePush().catch(() => {})
  await api('/auth/sign-out', 'POST', {})
  forget()
  useUI.getState().toast('Signed out')
}
export const signOutOthers = () => api('/auth/revoke-other-sessions', 'POST', {})
export async function deleteAccount(email: string) {
  await api('/me/account', 'DELETE', { email })
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()
  await sub?.unsubscribe()
  forget()
  useUI.getState().toast('Your account and everything in it has been deleted')
}
export async function saveName(name: string) {
  await api('/auth/update-user', 'POST', { name })
  set((s) => ({ user: s.user && { ...s.user, name } }))
}

// ── Reminders while CalPal is closed ──

const appleTouch = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const needsInstall = () => appleTouch() && !matchMedia('(display-mode: standalone)').matches

async function subscribe() {
  const key = useAccount.getState().methods.push
  const reg = await navigator.serviceWorker?.getRegistration()
  if (!key || !reg?.pushManager) return false
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
  await api('/me/push', 'POST', sub.toJSON())
  set({ push: true })
  return true
}
/** Turns reminders on here. Returns a message if something stands in the way. */
export async function enablePush(): Promise<string | null> {
  if (needsInstall()) return 'On iPhone and iPad, add CalPal to your Home Screen first, then turn this on there.'
  if (!('Notification' in window)) return 'This browser can’t show notifications.'
  if ((await Notification.requestPermission()) !== 'granted') return 'Notifications are blocked. Allow them for this site in your browser settings.'
  useStore.getState().setSettings({ notify: true })
  if (useAccount.getState().state !== 'in') return null
  try { await subscribe(); return null } catch (e) { return e instanceof ApiError ? e.message : 'This browser wouldn’t register for reminders. They’ll still show while CalPal is open.' }
}
export async function disablePush() {
  useStore.getState().setSettings({ notify: false })
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()
  if (sub) { await api('/me/push', 'DELETE', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe() }
  set({ push: false })
}
/** Browsers replace subscriptions now and then, so confirm ours on every start. */
async function refreshPush() {
  if (useStore.getState().settings.notify && 'Notification' in window && Notification.permission === 'granted') await subscribe().catch(() => {})
}

// ── Links ──

export interface Share { token: string; scope: 'all' | 'project' | 'day'; target: string | null; detail: 'titles' | 'busy' }
export const shareUrl = (t: string) => `${location.origin}/s/${t}`
export const feedUrl = (t: string) => `${location.origin}/api/cal/${t}.ics`
export async function copy(text: string, what = 'Link copied') {
  try { await navigator.clipboard.writeText(text); useUI.getState().toast(what) }
  catch { useUI.getState().toast('Couldn’t copy. Select the link and copy it yourself.') }
}
export async function shareDay(day: string) {
  if (useAccount.getState().state !== 'in') { useUI.setState({ accountOpen: true }); return }
  try {
    await syncNow()
    const s = await api<Share>('/me/shares', 'POST', { scope: 'day', target: day, detail: 'titles' })
    await copy(shareUrl(s.token), `Link to ${day === today() ? 'today' : fmtInline(day)} copied. Anyone who has it can see the titles and times.`)
  } catch (e) { useUI.getState().toast((e as Error).message) }
}
