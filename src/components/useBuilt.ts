import { useMemo } from 'react'
import { buildings, streakOf, totals } from '../lib/build'
import { today } from '../lib/date'
import { useStore } from '../lib/store'

/** What has been finished on each day. */
export function useBuilt() {
  const tasks = useStore((s) => s.tasks)
  const projects = useStore((s) => s.projects)
  const habits = useStore((s) => s.habits)
  const sessions = useStore((s) => s.sessions)
  const now = today()
  return useMemo(() => {
    const built = buildings({ tasks, projects, habits, sessions })
    const run = streakOf(built, now)
    return { built, run, sum: totals(built, sessions, run.best) }
  }, [tasks, projects, habits, sessions, now])
}
