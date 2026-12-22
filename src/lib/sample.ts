import { addDays, addMonths, today, weekday } from './date'
import { blankTask, uid } from './tasks'
import type { Habit, Project, Session, Task } from './types'

export const sampleProjects: Project[] = [
  { id: 'studio', name: 'Studio', hatch: 'diag' },
  { id: 'home', name: 'Home', hatch: 'grid' },
  { id: 'health', name: 'Health', hatch: 'dots' },
  { id: 'learning', name: 'Learning', hatch: 'horiz' },
]

type Row = [title: string, project: string, time: number | null, dur: number, notes?: string]
const weekdayPool: Row[][] = [
  [['Sketch lobby options', 'studio', 600, 120], ['Reply to the surveyor', 'studio', 840, 30]],
  [['Client call, Harbour Row', 'studio', 660, 60, 'Ask about the revised budget.'], ['Dentist', 'health', 930, 45]],
  [['Model the stair core', 'studio', 600, 180], ['Order door samples', 'studio', 870, 30], ['Pick up groceries', 'home', 1080, 45]],
  [['Site visit, Canal Street', 'studio', 570, 150, 'Boots and hard hat are in the car.']],
  [['Mark up planning set', 'studio', 615, 105], ['Portfolio review with Ines', 'studio', 840, 90], ['Italian lesson', 'learning', 1110, 60]],
  [['Write tender notes', 'studio', 600, 150], ['Fix the kitchen tap', 'home', 1095, 45]],
  [['Print presentation boards', 'studio', 690, 60], ['Physio', 'health', 960, 45]],
  [['Structural review', 'studio', 600, 90], ['Update the door schedule', 'studio', 780, 120], ['Dinner with Theo', 'home', 1170, 120]],
]
const weekendPool: Row[][] = [
  [['Long run by the river', 'health', 540, 75]],
  [],
  [['Repot the balcony plants', 'home', 660, 60], ['Read two chapters', 'learning', null, 60]],
  [['Farmers market', 'home', 600, 60]],
]

export function sampleData() {
  const now = today()
  const first = addDays(addMonths(now, 0).slice(0, 8) + '01', -5)
  const tasks: Task[] = []
  let a = 0
  let b = 0
  for (let i = 0; i < 44; i++) {
    const d = addDays(first, i)
    const wd = weekday(d)
    const rows = wd === 0 || wd === 6 ? weekendPool[b++ % weekendPool.length] : weekdayPool[a++ % weekdayPool.length]
    if (d === now) continue
    for (const [title, project, time, dur, notes = ''] of rows)
      tasks.push(blankTask({ title, project, time, dur, notes, date: d, done: d < now }))
  }
  // Two things slipped, so carry-over has something to show.
  const last = tasks.filter((t) => t.date! < now).slice(-3)
  last.slice(0, 2).forEach((t) => { t.done = false })

  tasks.push(
    blankTask({ title: 'Review the concept drawings', project: 'studio', date: now, time: 585, dur: 75, done: true }),
    blankTask({
      title: 'Finish the section through the stairs', project: 'studio', date: now, time: 690, dur: 120, flag: true,
      notes: 'Issue at 1:50, with the handrail detail called out.',
      steps: [
        { id: uid(), text: 'Trace the updated structure', done: true },
        { id: uid(), text: 'Add floor levels', done: false },
        { id: uid(), text: 'Dimension the landings', done: false },
      ],
    }),
    blankTask({ title: 'Call the timber supplier', project: 'studio', date: now, time: 870, dur: 30 }),
    blankTask({ title: 'Italian lesson', project: 'learning', date: now, time: 1110, dur: 60 }),
    blankTask({ title: 'Water the plants', project: 'home', date: now, dur: 15 }),
    blankTask({ title: 'Book the train to Lyon', project: 'home', date: now, dur: 15 }),
    blankTask({ title: 'Studio stand-up', project: 'studio', date: first, time: 540, dur: 30, repeat: 'weekdays',
      doneOn: Array.from({ length: 44 }, (_, i) => addDays(first, i)).filter((d) => d <= now) }),
    blankTask({ title: 'Swim', project: 'health', date: addDays(first, 2), time: 435, dur: 45, repeat: 'weekly',
      doneOn: [0, 7, 14, 21, 28, 35].map((n) => addDays(first, n + 2)).filter((d) => d < now) }),
    blankTask({ title: 'Draw up shelves for the hallway', project: 'home', dur: 90 }),
    blankTask({ title: 'Try the ceramics class', project: 'learning', dur: 120 }),
    blankTask({ title: 'Archive last year’s projects', project: 'studio', dur: 180 }),
  )

  const run = (n: number, gaps: number[]) =>
    Array.from({ length: n }, (_, i) => i + 1).filter((i) => !gaps.includes(i)).map((i) => addDays(now, -i))
  const habits: Habit[] = [
    { id: uid(), name: 'Draw for ten minutes', days: run(13, [6]) },
    { id: uid(), name: 'Walk outside', days: [now, ...run(13, [3, 9])] },
    { id: uid(), name: 'Screens off by ten', days: run(13, [1, 4, 5, 11]) },
  ]
  const at = (back: number, h: number) => { const d = new Date(); d.setDate(d.getDate() - back); d.setHours(h, 5, 0, 0); return d.getTime() }
  const sessions: Session[] = [[1, 10, 45], [1, 14, 25], [2, 11, 25], [3, 10, 60], [4, 15, 25], [4, 16, 25], [6, 11, 45]]
    .map(([back, h, min]) => ({ id: uid(), at: at(back, h), min, task: null }))
  // Marked, so clearing the sample can leave people's own tasks alone.
  const mark = <T extends { id: string }>(x: T) => ({ ...x, id: `sample-${x.id}` })
  return { tasks: tasks.map(mark), projects: sampleProjects, habits: habits.map(mark), sessions: sessions.map(mark), notes: {} as Record<string, string> }
}
