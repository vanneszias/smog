# Web

The site and the server, in one Cloudflare Worker.

## What we use

| For | We use |
|---|---|
| Install and scripts | Bun |
| Pages | TanStack Start and React |
| API for the apps | Hono, with OpenAPI from the code |
| Database | D1 with Drizzle. Search is plain TypeScript. |
| Sign-in | Better Auth: emailed code, Google, Apple |
| Files | R2, for videos, drawings and logos |
| Guest favorites from the old app | KV, for one year. Loaded by `move/guests.ts` |
| Video | Plain MP4 from R2. Cloudflare Media Transformations converts new ones. |
| Payments | Mollie, with plain `fetch` |
| Email | Cloudflare Email Service |
| QR code | uqr, as an SVG from the server |
| PDF | Cloudflare Browser Run, from an HTML page |
| Lint and tests | Biome and Vitest |

Wrangler deploys it. Wrangler needs Node, so install Node next to Bun.
Versions are pinned in `package.json`. We stay on version 1 of the Cloudflare Vite plugin: version 2 cannot read `wrangler.jsonc`.

## Run it

You need Bun 1.4 and Node 24. Work in this folder.

```bash
bun install
bun run db:local        # make the local database, with six gestures
bun run dev             # the site on http://localhost:5173
```

Sign in with any address, like `me@example.com`. No email goes out: the code is in the terminal of `bun run dev`.

Make yourself an admin, after you signed in once:

```bash
bunx wrangler d1 execute smog-web-local --local --config wrangler.jsonc --command "UPDATE user SET role = 'admin' WHERE email = 'me@example.com'"
```

On staging, use `smog-web-staging --env staging --remote`. After that, admins give others a role on `/admin/users`.

Your own database and bucket are called `smog-web-local`. `smog-web` is production, so never use that name here.

Before you push:

```bash
bun run lint
bun run build           # also writes src/routeTree.gen.ts
bun run typecheck
bun run test            # fails when api/ is out of date
bun run api:write       # writes api/openapi.json and api/samples
```

Changed a table? Edit `src/db/schema.ts`, run `bun run db:generate`, and add `STRICT` to new tables in the migration by hand, as in the [schema](../docs/schema.sql).
Does Drizzle want to drop and remake a table? Never let it: rows that point to that table go too. Write the change by hand, like `0005_videos_on_r2.sql`.

Staging:

```bash
bun run db:staging      # migrations only, staging holds the real gestures
bun run deploy:staging
```

Production works the same, with `db:production` and `deploy:production`. Only do that from `rewrite`, after staging is right.

A new Worker needs its own secret, once. Changing it signs everyone out. This never shows it:

```bash
openssl rand -base64 32 | bunx wrangler secret put AUTH_SECRET --config wrangler.jsonc --env staging
```

Production has its secret already. Its database and files are in the EU: they need `--env production`, and for files `--jurisdiction eu`.

Sign in with Google and Apple needs keys: see [keys](../docs/keys.md). Without them there is no button.

Videos are in R2. The six gestures of `db:local` have none on your own computer. Copy them once, with ffmpeg installed:

```bash
grep -oE "videos/\w+" src/db/seed.sql | cut -d/ -f2 > .wrangler/ids.txt
bun scripts/copy-videos.ts .wrangler/ids.txt --local
```

Cloudflare converts what an admin uploads, but only online, with the `media` binding. On your own computer an MP4 with H.264 stays as it is, and other videos are refused.
The Cloudflare docs only promise MP4 with H.264 as input. An iPhone often films in HEVC (`.mov`): that may work, but they did not test it. When it fails, the admin reads what to do.

To take payments, the Worker needs a key from Mollie. Staging only takes one that starts with `test_`, production gets `live_`:

```bash
bunx wrangler secret put MOLLIE_API_KEY --config wrangler.jsonc --env staging
```

Online, `SITE_URL` in `wrangler.jsonc` must be filled in too. Without one of them everything works, except sponsoring. Mollie cannot reach your own computer, so there a payment stays open until the job of every hour asks for it.

## Folders

```
web/src/
  features/   the rules, one folder each:
              gestures  lists  teaching  sponsoring  admin  account
  routes/     pages
  api/        calls for the apps
  db/         tables and migrations
  texts.ts    every text, in Dutch, English and French
  locale.ts   picks the language: account, then cookie, then browser, then Dutch
  session.ts  who looks at this page, from the cookie
  jobs.ts     what runs when
  email.ts    sends every email
```

## House rules

- A page and an API call use the same function from `features/`. A page never calls our own API.
- Only `features/` touches the database.
- Plain HTML: real buttons, links, forms and headings. No CSS framework.
- Pages work with a keyboard and a screen reader from day one.
- The site signs in with a cookie. The apps send a token. The API never looks at the cookie.
- A change from a page is a server function with `method: "POST"`. TanStack Start refuses those from other sites. That check is in `src/start.ts`. Keep it there.
- When a rule says no, throw `Refused`. The API and the pages turn its code into an answer.
- All email goes through one `sendEmail()`.
- The rules are in [rules](../docs/rules.md) and [money](../docs/money.md). Tables are in [schema](../docs/schema.sql).

- Notes, drawings and lessons are private. Check for a teacher in every function that reads or writes them.
- Money changes in one batch that checks the state itself, see `features/sponsoring/settle.ts`. Emails go out after it.
- Never change or delete anything at Mux. The old app still plays those videos.
- `/videos/` is the only folder in R2 that is open to everyone. See `features/gestures/serve-video.ts`.

## Timers

- Every hour: check unpaid checkouts.
- Every day: end sponsorships, send reminders, clean up.
- Try one while `bun run dev` runs: `curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=0+0+*+*+*"`

## Watch out

- Cloudflare email sending is in beta and starts with a low daily limit. Ask for more before launch. Sign-in codes depend on it.
