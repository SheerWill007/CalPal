import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { today } from '../lib/date'
import { sharedToken, useStore, useUI } from '../lib/store'
import type { Project, Task } from '../lib/types'

interface Payload { name: string | null; day: string | null; busy: boolean; weekStart: 0 | 1; h24: boolean; tasks: Task[]; projects: Project[] }

/** Loads a shared calendar into the read-only store. */
export function useShared() {
  const [info, setInfo] = useState<{ title: string; day: string | null } | { error: string } | null>(null)
  useEffect(() => {
    if (!sharedToken) return
    api<Payload>(`/public/${sharedToken}`).then((p) => {
      useStore.setState((s) => ({ tasks: p.tasks, projects: p.projects, settings: { ...s.settings, weekStart: p.weekStart, h24: p.h24 } }))
      if (p.day) useUI.setState({ view: 'day', date: p.day })
      else if (!location.hash) useUI.setState({ view: 'month', date: today() })
      setInfo({ title: `${p.name ? `${p.name}’s` : 'A shared'} ${p.day ? 'day' : 'calendar'}${p.busy ? ', busy times only' : ''}`, day: p.day })
    }).catch((e) => setInfo({ error: (e as Error).message }))
  }, [])
  return info
}
