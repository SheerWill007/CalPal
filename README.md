# CalPal

A planner that draws your time as a building site. Every task is a floor, every day is a tower.

```
npm install
npm run dev:api    # the server, with a local Postgres; sign-in codes print here
npm run dev        # the app, in a second terminal
npm test           # everything, including the server against a real Postgres
npm run build      # type check and build the app to dist/
```

The app also runs without the server. Accounts simply stay hidden.

## What it does

- **Month**: calendar grid linked to a model you can turn. One floor is 30 minutes; finished work is solid, planned work is line drawing, today is in colour.
- **Week and Day**: drag empty space to add, a block to move it, its lower edge to resize. Moving one day of a repeat leaves the series alone.
- **Board**: tasks by project, including unscheduled ones.
- **Focus**: set the height of a tower, then build it a floor a minute.
- **Add or find** (`N`): type `Site visit fri 14:00 2h #studio !` or `Swim every thursday 7am`.
- Habits, notes, carry-over, backup, `.ics` export, offline use after the first visit.

With an account:

- **Sync** across devices. Edits made offline on two devices are merged field by field.
- **Reminders** when CalPal is closed, and an optional **morning email**, in your own time zone.
- **Calendar link** that keeps Google or Apple Calendar up to date.
- **Sharing** of everything, one project or one day, with titles or as busy times only.

## How the server works

| | |
| --- | --- |
| API | Hono, in `server/`. Runs as one Neon Function; Vercel passes `/api` to it |
| Database | Postgres. `server/schema.sql`, plus the tables Better Auth makes |
| Sign-in | Better Auth: a code by email, or Google |
| Sync | Every record has a revision. Edits based on an old one come back to be merged (`src/lib/records.ts`) |
| Reminders | A schedule calls `POST /api/tick` each minute. A small stored file says when the next one is due, so the database can sleep until then (`server/gate.ts`) |

To deploy: copy `.env.example` to `.env.production` and fill it in, run `npx neon link` and `npx neon env pull`, then `npm run db:migrate` and `npm run deploy:api`. `neon.ts` describes what gets created. Point the `/api` rewrite in `vercel.json` at the address it prints. Vercel builds the app on every push to `main`.

## Design

| | |
| --- | --- |
| Concept | An architect's drawing sheet. Labels such as "1 floor = 30 min" are true scales, not decoration |
| Type | Archivo for everything read, Martian Mono for measurements |
| Colour | Film grey, ink and one marker colour. The dark theme is a blueprint |
| Projects | Told apart by material hatches instead of colours |
| Surface | Hairlines, square corners, no shadows |

Tokens are at the top of `src/styles.css`. The drawing code is in `src/lib/iso.ts`.
