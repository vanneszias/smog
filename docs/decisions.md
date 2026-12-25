# Decisions

One line of why, and what we said no to. Change your mind? Change the line.

| We do | Why | Not |
|---|---|---|
| Three native clients | Best fit for every phone, tablet and computer | One React Native app |
| TanStack Start for the web | Fast pages and typed links. The admin has big forms, and React is good at those. | Hono pages, less code but harder for the admin |
| Hono + OpenAPI for the API | One contract that Swift and Kotlin can follow | oRPC, great for TypeScript only |
| Drizzle on D1 | Typed queries and migrations | Plain SQL, no type checks |
| Hand-written Swift and Kotlin clients | About 20 calls, easy to read | Generated clients |
| Plain folders | Only the web and API are JavaScript | Turborepo |
| Browser Run for the PDF | Print a normal HTML page | The old 938-line PDF engine |
| Search in plain TypeScript, over all gestures | There are about 500, so it takes a few milliseconds | An FTS5 search table to keep in sync |
| uqr for the QR code, on the server | Small, no other packages, and the browser loads nothing extra | A QR library in the browser |
| Better Auth, three ways in | Works on web and native | Passwords, email links, passkeys |
| Google and Apple through our site, also in the apps | One Google client and one Apple Services ID, and Android gets Apple too | The sheets of iOS and Android, with their own ids and code |
| Our own steps for Google and Apple, with the token checks of Better Auth | Its own addresses stay off the internet, and an app gets a one-time code | The callback of Better Auth |
| Make Apple's client secret for each call | Apple lets it last six months at most, and nobody has to remember that | A secret we renew by hand |
| Count sign-in tries in D1 | Cloudflare's rate limit binding let 50 tries in a row through on staging | The rate limit binding |
| Favorites and lessons are lists | One thing to build instead of three | Separate tables |
| Three languages in code | No translation screens to build | Languages as data |
| No statistics | No banner, no consent log | OpenPanel |
| Videos as plain MP4 on R2 | 487 clips of 11 seconds are half a GB, so it is free, and every phone and browser plays them without a library | Mux with hls.js |
| Cloudflare Media Transformations for a new video | Makes an MP4 of what an admin uploads, free while it is in beta | Our own ffmpeg server |
| Cloudflare Vite plugin 1 | Version 2 cannot read `wrangler.jsonc` | Version 2 with the new `cf` tool |
| Media3, Retrofit and kotlinx.serialization on Android | The usual picks for video, calls and JSON | Writing our own |
| Apps load the whole catalogue in one call | About 27 KB, and it makes offline reading simple | Pages of 20 |
| Navigation 3 and Material adaptive on Android | List next to the gesture on wide screens, from Google | Our own layout code |
| A fresh branch, old code under the tag `old-app` | Clean history, and we can still copy rules and tests | Old and new code side by side |

## Answers from the owner

Given on 24 December 2026.

- **Release:** a completely new app, as an update of the one in the stores. Same bundle id and package. A separate new app could not read the guest id on the phone, so saved favorites would be lost.
- **Guest favorites and lists:** we save them.
- **Domain:** we keep `app.smog.vlaanderen`.
- **Shared lists:** view only.
- **Mac:** a real Mac app. It replaces the iPad app on Mac for good.
- **Rejected sponsorship:** the sponsor gets the money back.

## What native costs us

- No instant fixes. Every app fix waits for store review.
- Client work is done three times.
- Clients can drift apart.

How we keep it small: see "How we work" in the [plan](../PLAN.md).

## Open risks

- **No Turnstile in the apps.** We use rate limits per network and per email address. Someone could still make us send many codes, and that uses up our email quota. Watch the numbers. Add a check if it happens.
- **Hidden addresses of Apple.** They only stay the same within one Apple team. We do not know if WorkOS used ours. See [keys](keys.md#before-you-close-workos).
- **The link `smog://` is not only ours.** Another app on the phone could claim it and start a sign-in itself. People still have to choose their account at Google or Apple. `https` links that only our app can open would close this.
