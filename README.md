# CalPal

A simple calendar for your day.

```
npm install
npm run dev:api    # the server, with a local Postgres; sign-in codes print here
npm run dev        # the app, in a second terminal
npm test           # everything, including the server against a real Postgres
npm run build      # type check and build the app to dist/
```

The app also runs without the server. Accounts simply stay hidden.

## What it does

- **Calendar**: your month beside the day you pick. Also as a week, or in 3D, where fuller days stand taller.
- **Today**: your hours, loose tasks, habits and notes.
- **Tasks**: everything still to do, in the order it comes up.
- **Focus**: a timer that stacks one layer a minute.
- **One line to add anything**: `Lunch with Sam friday 1pm #work` or `Swim every thursday 7am`.

With an account:

- **Sync** across devices. Edits made offline on two devices are merged field by field.
- **Reminders** when CalPal is closed, and an optional **morning email** (needs your own mail service), in your own time zone.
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

- One idea per screen, and one accent colour, kept for today and the main button.
- Details such as repeats, steps and notes stay under "More" until wanted.
- The system font on Apple devices, Inter elsewhere.

Colours and sizes are at the top of `src/styles.css`. The 3D drawing code is in `src/lib/iso.ts`.
