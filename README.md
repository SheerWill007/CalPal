# CalPal

A planner that draws your time as a building site. Every task is a floor, every day is a tower.

```
npm install
npm run dev      # develop
npm test         # date, repeat and quick-add tests
npm run build    # type check and build to dist/
```

## What it does

- **Month**: calendar grid linked to a model you can turn. One floor is 30 minutes; finished work is solid, planned work is line drawing, today is in colour.
- **Week and Day**: drag empty space to add, a block to move it, its lower edge to resize. Moving one day of a repeat leaves the series alone.
- **Board**: tasks by project, including unscheduled ones.
- **Focus**: set the height of a tower, then build it a floor a minute.
- **Add or find** (`N`): type `Site visit fri 14:00 2h #studio !` or `Swim every thursday 7am`.
- Habits, notes, carry-over, reminders while open, backup and `.ics` export, offline use after the first visit.

Data lives in the browser's local storage. There is no account or sync.

## Design

| | |
| --- | --- |
| Concept | An architect's drawing sheet. Labels such as "1 floor = 30 min" are true scales, not decoration |
| Type | Archivo for everything read, Martian Mono for measurements |
| Colour | Film grey, ink and one marker colour. The dark theme is a blueprint |
| Projects | Told apart by material hatches instead of colours |
| Surface | Hairlines, square corners, no shadows |

Tokens are at the top of `src/styles.css`. The drawing code is in `src/lib/iso.ts`.
