# CalPal

A planner that builds with you. Everything you finish adds a floor to the day’s tower.

```
npm install
npm run dev:api    # the server, with a local Postgres; sign-in codes print here
npm run dev        # the app, in a second terminal
npm test           # everything, including the server against a real Postgres
npm run build      # type check and build the app to dist/
```

The app also runs without the server. Accounts simply stay hidden.

## What it does

- **Today**: what is done, what comes next, and one suggested step. Finish something and the crane sets another floor in place.
- **Plan my day** and **Wrap up**: three short steps in the morning, one in the evening.
- **Calendar**: a month, a week, or a model of the month you can turn.
- **Tasks**: everything still to do, in the order it comes up.
- **Focus**: a tower that gains a storey a minute, with rounds, breaks, background sound and a place to park stray thoughts.
- **Progress**: a streak that forgives one missed day, your week against your goal, habits, your best hours and twelve milestones.
- **Templates**: good days, saved to use again.
- **One line to add anything**: `Lunch with Sam friday 1pm #work` or `Swim every thursday 7am`.

With an account:

- **Sync** across devices. Edits made offline on two devices are merged field by field.
- **Reminders** when CalPal is closed, an evening nudge if nothing is finished yet, and an optional **morning email** (needs your own mail service), in your own time zone.
- **Calendar link** that keeps Google or Apple Calendar up to date.
- **Sharing** of everything, one project or one day, with titles or as busy times only.

## How the server works

| | |
| --- | --- |
| API | Hono, in `server/`. Runs as one Neon Function; Vercel passes `/api` to it |
| Database | Postgres. `server/schema.sql`, plus the tables Better Auth makes |
| Sign-in | Better Auth, with a code by email. Neon sends the codes until `RESEND_API_KEY` is set |
| Sync | Every record has a revision. Edits based on an old one come back to be merged (`src/lib/records.ts`) |
| Reminders | A schedule calls `POST /api/tick` each minute. A small stored file says when the next one is due, so the database can sleep until then (`server/gate.ts`) |

To deploy: copy `.env.example` to `.env.production` and fill it in, run `npx neon link` and `npx neon env pull`, then `npm run db:migrate` and `npm run deploy:api`. `neon.ts` describes what gets created. Point the `/api` rewrite in `vercel.json` at the address it prints. Vercel builds the app on every push to `main`.

## Design

- Technical drawing: thin lines, dimension marks, solid colour. No cartoons.
- Projects bring the colour. The page itself is paper, ink and one blue.
- Everything finished counts the same way: a task, a habit or 25 minutes of focus is one floor (`src/lib/build.ts`).
- Drawings move while something happens, then come to rest. They go straight to the finished picture for people who prefer less motion.

Colours and sizes are at the top of `src/styles.css`. The drawings are plain canvas, in `src/drawing/`: `iso.ts` is the projection, `parts.ts` the storeys and crane, and `site.ts`, `tower.ts`, `month.ts` and `week.ts` the four drawings.
