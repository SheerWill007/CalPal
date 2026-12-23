import { addDays, today, weekday } from './date'
import { blankTask, uid } from './tasks'
import type { Blueprint, Habit, Project, Session, Task } from './types'

export const starterProjects: Project[] = [
  { id: 'work', name: 'Work', hatch: 'diag' },
  { id: 'health', name: 'Health', hatch: 'dots' },
  { id: 'home', name: 'Home', hatch: 'cross' },
]
/** One task per line, exactly as you would type it. */
export const starterBlueprints: Blueprint[] = [
  { id: 'bp-morning', name: 'Good morning', hatch: 'cross', lines: 'Glass of water 7:30 5m #health\nStretch 7:35 10m #health\nPlan the day 7:45 10m' },
  { id: 'bp-deep', name: 'Deep work day', hatch: 'diag', lines: 'Phone in another room 9:00 5m\nDeep work, first round 9:05 90m #work !\nWalk around the block 10:35 15m #health\nDeep work, second round 11:00 60m #work\nEmail and messages 14:00 30m #work' },
  { id: 'bp-reset', name: 'Weekly reset', hatch: 'grid', lines: 'Clear the desk 17:00 20m #home\nPlan the week 17:30 30m\nPack the bag for tomorrow 18:00 10m #home' },
]

/** days from today, title, project, time in minutes, length */
const plan: [number, string, string, number | null, number][] = [
  [-22, 'Plan the month', 'work', 600, 60], [-21, 'Groceries', 'home', 1080, 45], [-20, 'Dentist', 'health', 930, 45], [-19, 'Send the invoice', 'work', 660, 30], [-18, 'Tidy the shed', 'home', 600, 90],
  [-16, 'Write the brief', 'work', 600, 90], [-15, 'Dinner with Theo', 'home', 1170, 120], [-14, 'Project review', 'work', 840, 90], [-14, 'Fix the kitchen tap', 'home', 1080, 45],
  [-11, 'Budget', 'work', 660, 60], [-11, 'Yoga', 'health', 1110, 60], [-10, 'Prepare slides', 'work', 600, 120], [-10, 'Book the train', 'home', null, 15], [-8, 'Farmers market', 'home', 600, 60],
  [-7, 'Team planning', 'work', 600, 90], [-7, 'Physio', 'health', 960, 45], [-6, 'Interview notes', 'work', 840, 60], [-5, 'Bake bread', 'home', 960, 90], [-4, 'Present the draft', 'work', 660, 60], [-4, 'Swim', 'health', 1110, 45],
  [-3, 'Call the bank', 'home', 690, 15], [-3, 'Update the site', 'work', 840, 90], [-2, 'Water the plants', 'home', null, 15], [-2, 'One-to-one with Ana', 'work', 660, 45], [-1, 'Send feedback', 'work', 900, 30], [-1, 'Pick up the parcel', 'home', null, 15],
  [1, 'Lunch with Ana', 'home', 780, 60], [2, 'Present the proposal', 'work', 660, 60], [4, 'Farmers market', 'home', 600, 60], [6, 'Yoga', 'health', 1110, 60], [7, 'Team planning', 'work', 600, 90],
  [9, 'Renew passport', 'home', null, 30], [12, 'Physio', 'health', 960, 45], [15, 'Weekend by the sea', 'home', 540, 180], [19, 'Quarterly review', 'work', 840, 90],
]

export function sampleData() {
  const now = today()
  const tasks: Task[] = plan.map(([n, title, project, time, dur]) => {
    const date = addDays(now, n)
    const done = n < 0 && title !== 'Pick up the parcel'
    return blankTask({ title, project, time, dur, date, done, doneAt: done ? date : null })
  })
  tasks.push(
    blankTask({ title: 'Morning run', project: 'health', date: now, time: 450, dur: 30, done: true, doneAt: now }),
    blankTask({ title: 'Team catch-up', project: 'work', date: now, time: 600, dur: 45 }),
    blankTask({
      title: 'Write the proposal', project: 'work', date: now, time: 840, dur: 90, flag: true,
      steps: [{ id: uid(), text: 'Outline', done: true }, { id: uid(), text: 'Budget', done: false }, { id: uid(), text: 'Timeline', done: false }],
    }),
    blankTask({ title: 'Call Mum', project: 'home', date: now, dur: 15 }),
    blankTask({ title: 'Learn to make fresh pasta', project: 'home', dur: 120 }),
    blankTask({ title: 'Sort the holiday photos', project: 'home', dur: 60 }),
  )
  const run = (n: number, gaps: number[]) => Array.from({ length: n }, (_, i) => i + 1).filter((i) => !gaps.includes(i)).map((i) => addDays(now, -i))
  const habits: Habit[] = [
    { id: uid(), name: 'Read ten pages', hatch: 'grid', days: run(22, [6, 9, 12, 13, 17, 19, 21]) },
    { id: uid(), name: 'Walk outside', hatch: 'vert', days: [now, ...run(22, [3, 9, 12, 13, 16, 17, 20])] },
    { id: uid(), name: 'No phone in bed', hatch: 'back', days: run(16, [1, 4, 5, 9, 11, 12, 13, 15]) },
  ]
  // Focus on most working days, longer now than three weeks ago.
  const sessions: Session[] = Array.from({ length: 22 }, (_, i) => i + 1).filter((i) => ![0, 6].includes(weekday(addDays(now, -i))) && ![9, 12, 13, 17].includes(i)).flatMap((i) => {
    const at = (h: number) => { const d = new Date(); d.setDate(d.getDate() - i); d.setHours(h, 25, 0, 0); return d.getTime() }
    return [{ id: uid(), at: at(10), min: i < 9 ? 45 : 25, task: null }, ...(i % 3 === 0 ? [{ id: uid(), at: at(15), min: 25, task: null }] : [])]
  })
  // Marked, so clearing the sample can leave people's own things alone.
  const mark = <T extends { id: string }>(x: T) => ({ ...x, id: `sample-${x.id}` })
  return { tasks: tasks.map(mark), projects: starterProjects, habits: habits.map(mark), sessions: sessions.map(mark), notes: {} as Record<string, string>, blueprints: starterBlueprints }
}
