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
| Files | R2, for logos and drawings |
| Guest favorites from the old app | KV, until claims stop |
| Video | Mux |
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

Before you push:

```bash
bun run lint
bun run build           # also writes src/routeTree.gen.ts
bun run typecheck
bun run test            # fails when api/ is out of date
bun run api:write       # writes api/openapi.json and api/samples
```

Changed a table? Edit `src/db/schema.ts`, run `bun run db:generate`, and add `STRICT` to new tables in the migration by hand, as in the [schema](../docs/schema.sql).

Staging:

```bash
bun run db:staging      # migrations only, staging holds the real gestures
bun run deploy:staging
```

A new Worker needs its own secret, once. Changing it signs everyone out. This never shows it:

```bash
openssl rand -base64 32 | bunx wrangler secret put AUTH_SECRET --config wrangler.jsonc --env staging
```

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
  email.ts    sends every email
```

## House rules

- A page and an API call use the same function from `features/`. A page never calls our own API.
- Only `features/` touches the database.
- Plain HTML: real buttons, links, forms and headings. No CSS framework.
- Pages work with a keyboard and a screen reader from day one.
- The site signs in with a cookie. The apps send a token. The API never looks at the cookie.
- A change from a page is a server function with `method: "POST"`. TanStack Start refuses those from other sites. If you ever add `src/start.ts`, add its CSRF middleware too.
- When a rule says no, throw `Refused`. The API and the pages turn its code into an answer.
- All email goes through one `sendEmail()`.
- The rules are in [rules](../docs/rules.md) and [money](../docs/money.md). Tables are in [schema](../docs/schema.sql).

## Timers

- Every hour: check unpaid checkouts.
- Every day: end sponsorships, send reminders, clean up.

## Watch out

- Cloudflare email sending is in beta and starts with a low daily limit. Ask for more before launch. Sign-in codes depend on it.
