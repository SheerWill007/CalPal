import type { Data } from './store'
import { blankTask } from './tasks'
import type { Blueprint, Habit, Prefs, Project, Session, Task } from './types'

/** Sync works on small records, so two devices only collide when they touch the same thing. */
export const KINDS = ['task', 'project', 'habit', 'session', 'note', 'blueprint', 'prefs'] as const
export type Kind = (typeof KINDS)[number]
export type Json = Record<string, unknown>
export type Records = Map<string, Json>

export const PREF_KEYS = ['accent', 'weekStart', 'h24', 'lead', 'digest', 'digestAt', 'tz', 'goal', 'planned', 'wrapped', 'unlocked', 'nudge', 'nudgeAt'] as const
export const pickPrefs = (s: Prefs) => Object.fromEntries(PREF_KEYS.map((k) => [k, s[k]])) as unknown as Prefs

/** Same value, same string, whatever order the keys arrive in. */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join()}]`
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canon(x)}`).join()}}`
  return JSON.stringify(v) ?? 'null'
}
const same = (a: unknown, b: unknown) => canon(a) === canon(b)

export function toRecords(d: Data, prefs: Prefs): Records {
  const out: Records = new Map()
  const put = (kind: Kind, id: string, v: object) => out.set(`${kind}/${id}`, v as Json)
  d.tasks.forEach((t) => put('task', t.id, t))
  d.projects.forEach((p, pos) => put('project', p.id, { ...p, pos }))
  d.habits.forEach((h, pos) => put('habit', h.id, { ...h, pos }))
  d.blueprints.forEach((b, pos) => put('blueprint', b.id, { ...b, pos }))
  d.sessions.forEach((s) => put('session', s.id, s))
  Object.entries(d.notes).forEach(([day, text]) => put('note', day, { text }))
  put('prefs', 'prefs', pickPrefs(prefs))
  return out
}

export function fromRecords(r: Records): Data & { prefs?: Prefs } {
  const of = <T>(kind: Kind) => [...r].filter(([k]) => k.startsWith(`${kind}/`)).map(([, v]) => v as T)
  const ordered = <T extends object>(kind: Kind) =>
    of<T & { pos: number; id: string }>(kind).sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1)).map(({ pos: _, ...x }) => x as unknown as T)
  return {
    tasks: of<Task>('task').map((t) => ({ ...blankTask(), ...t })),
    projects: ordered<Project>('project'),
    habits: ordered<Habit>('habit'),
    blueprints: ordered<Blueprint>('blueprint'),
    sessions: of<Session>('session').sort((a, b) => a.at - b.at),
    notes: Object.fromEntries([...r].filter(([k]) => k.startsWith('note/')).map(([k, v]) => [k.slice(5), (v as { text: string }).text])),
    prefs: r.get('prefs/prefs') as Prefs | undefined,
  }
}

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
const listed = (v: unknown): v is (Json & { id: string })[] => Array.isArray(v) && v.every((x) => typeof x?.id === 'string')

/** Three-way merge. Whoever changed a field wins it; if both did, lists combine and this device keeps the rest. */
export function merge(base: Json | null, mine: Json, theirs: Json): Json {
  const out: Json = {}
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const [b, m, t] = [base?.[k], mine[k], theirs[k]]
    if (same(m, t) || same(m, b)) out[k] = t
    else if (base && same(t, b)) out[k] = m
    else if (strings(m) && strings(t)) {
      const was = new Set(strings(b) ? b : [])
      out[k] = [...new Set([...t, ...m])].filter((x) => !was.has(x) || (m.includes(x) && t.includes(x)))
    } else if (listed(m) && listed(t)) {
      const was = new Map((listed(b) ? b : []).map((x) => [x.id, x]))
      const kept = t.flatMap((x) => {
        const local = m.find((y) => y.id === x.id)
        return local ? [merge(was.get(x.id) ?? null, local, x)] : was.has(x.id) ? [] : [x]
      })
      out[k] = [...kept, ...m.filter((x) => !t.some((y) => y.id === x.id) && !was.has(x.id))]
    } else if (k === 'text' && typeof m === 'string' && typeof t === 'string')
      out[k] = m.includes(t) ? m : t.includes(m) ? t : `${t}\n\n${m}`
    else out[k] = base ? m : t
    if (out[k] === undefined) delete out[k]
  }
  return out
}
