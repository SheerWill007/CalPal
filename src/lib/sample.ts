import { addDays, today } from './date'
import { blankTask, uid } from './tasks'
import type { Habit, Project, Session, Task } from './types'

export const starterProjects: Project[] = [
  { id: 'work', name: 'Work', hatch: 'diag' },
  { id: 'home', name: 'Home', hatch: 'grid' },
  { id: 'health', name: 'Health', hatch: 'dots' },
]

/** days from today, title, project, time in minutes, length */
const plan: [number, string, string, number | null, number][] = [
  [-20, 'Plan the month', 'work', 600, 60], [-17, 'Dentist', 'health', 930, 45], [-15, 'Send the invoice', 'work', 660, 30],
  [-12, 'Dinner with Theo', 'home', 1170, 120], [-10, 'Project review', 'work', 840, 90], [-8, 'Fix the kitchen tap', 'home', 1080, 45],
  [-6, 'Yoga', 'health', 1110, 60], [-4, 'Prepare slides', 'work', 600, 120], [-2, 'Water the plants', 'home', null, 15],
  [-1, 'Pick up the parcel', 'home', null, 15],
  [1, 'Lunch with Ana', 'home', 780, 60], [2, 'Present the proposal', 'work', 660, 60], [4, 'Farmers market', 'home', 600, 60],
  [6, 'Yoga', 'health', 1110, 60], [7, 'Team planning', 'work', 600, 90], [9, 'Renew passport', 'home', null, 30],
  [12, 'Physio', 'health', 960, 45], [15, 'Weekend by the sea', 'home', 540, 180], [19, 'Quarterly review', 'work', 840, 90],
]

export function sampleData() {
  const now = today()
  const tasks: Task[] = plan.map(([n, title, project, time, dur]) =>
    blankTask({ title, project, time, dur, date: addDays(now, n), done: n < -1 }))
  tasks.push(
    blankTask({ title: 'Morning run', project: 'health', date: now, time: 450, dur: 30, done: true }),
    blankTask({ title: 'Team catch-up', project: 'work', date: now, time: 600, dur: 45 }),
    blankTask({
      title: 'Write the proposal', project: 'work', date: now, time: 840, dur: 90, flag: true,
      steps: [{ id: uid(), text: 'Outline', done: true }, { id: uid(), text: 'Budget', done: false }, { id: uid(), text: 'Timeline', done: false }],
    }),
    blankTask({ title: 'Call Mum', project: 'home', date: now, dur: 15 }),
    blankTask({ title: 'Learn to make fresh pasta', project: 'home', dur: 120 }),
  )
  const run = (n: number, gaps: number[]) => Array.from({ length: n }, (_, i) => i + 1).filter((i) => !gaps.includes(i)).map((i) => addDays(now, -i))
  const habits: Habit[] = [
    { id: uid(), name: 'Read', days: run(9, [6]) },
    { id: uid(), name: 'Walk', days: [now, ...run(9, [3])] },
    { id: uid(), name: 'Stretch', days: run(9, [1, 4, 5]) },
  ]
  // Marked, so clearing the sample can leave people's own tasks alone.
  const mark = <T extends { id: string }>(x: T) => ({ ...x, id: `sample-${x.id}` })
  return { tasks: tasks.map(mark), projects: starterProjects, habits: habits.map(mark), sessions: [] as Session[], notes: {} as Record<string, string> }
}
