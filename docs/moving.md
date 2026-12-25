# Moving from old to new

The repo says version 2.1.0 is in both stores and runs on Convex. Check the stores before you plan the launch.
Old files are in the tag `old-app`. Read one with `git show old-app:<path>`.

## Never change

| What | Value |
|---|---|
| iOS bundle id and Android package | `be.zias.smog` |
| Apple team | `96XKP6MU2A` |
| App Store id | `6758547774` |
| App link scheme | `smog://` |
| Links the apps open | `/gestures/*`. New on iOS: `/lists/*` |
| Build numbers | iOS above 51, Android above 80, and above every EAS build |
| Android signing | the same key as today, kept in EAS |

Also keep these working:
- `app.smog.vlaanderen/gestures/<old id>` redirects to the new page. Printed QR codes and old apps use it.
- The app can open these links itself, so the API call for one gesture accepts a slug or an old id.
- `/lists/<token>`: old view tokens stay the same.
- Other old paths: copy the table in `apps/site/src/lib/legacy-redirects.ts`.
- `POST /webhooks/mollie`: a second address for the webhook, not a redirect.
- The videos at Mux, until the old app is gone. We only copy them.

## Data

| Moves | Does not move |
|---|---|
| Gestures, categories, keywords, old ids | Edit links for lists |
| Users (email from WorkOS), roles | WorkOS sessions |
| Favorites and lists | Consent history |
| View links | |
| Sponsorships and payments | |

- The import is in `move/`. Its README says how to run it. Delete the folder after the launch.
- Everyone signs in again. Google, Apple or an emailed code finds the same account by email.
- The emails come from the WorkOS export. An account that is not in it does not move, but the lists it shared do.
- The import runs once. For a new rehearsal on staging, `--again` first deletes what it made. Never on production.
- A gesture that is there already keeps what an admin did. Only a video that is not from an admin is replaced.
- Favorites are the old favorites list, then what was still in `user_favorites`.
- All old view links stay the same. A private list stays private. Edit links stop.
- Lists shared by guests, or by an account that does not move, belong to "Oude gedeelde lijsten", an account nobody can sign in to. They are copies: the guest still gets their own lists in the app. Never delete that account.
- Shared favorites become a normal list, "Favorieten (gedeeld)", so people can stop sharing it.
- A sponsored gesture gets its own video back. The old one had the sponsor in it.
- One payment per Mollie id, with its gestures. We never make up a payment.
- Some payments were rejected after they were paid. Their Mollie ids are in `move/out/check-payments.txt`. Look if money must go back.
- Logos were only in the videos. An admin uploads them by hand, from `move/out/logos.txt`.
- Only categories that are published move.
- `bellen`, `verdriet` and `warm-voorwerpen` have no video, so they come in unpublished.
- The import stops before it writes when something does not fit, like a sponsor name over 35 characters.
- Staging gets masked people. Use `--keep <email>` for testers.

## Guest favorites

This one is easy to lose. People without an account in 2.1.0 have their favorites **in Convex, not on the phone**. The phone only holds `@smog_guest_id`. The old importer skips guests.

Plan:
1. The import writes `move/out/guests.jsonl`: one line per guest, with the SHA-256 of the guest id, the favorites and the lists. Put it in KV. No extra table.
2. On first start, the new app looks for the guest id in the old app's storage.
3. It sends the id to the server and gets the favorites and lists back. Asking again gives the same answer.
4. The app keeps both on the phone. Lists are read only until sign-in, then they join the account.
5. The app confirms. The server deletes the copy a week later, and all copies on a set date.

The guest id is the only secret, so claims are rate limited. Test it with a real 2.1.0 install that gets updated.

## Launch order

1. Test import on staging. Testers update from 2.1.0, not a clean install.
2. Put the new server on its own production address with a few demo gestures. Send the apps to both stores, set to "release by hand".
3. Both apps approved? Pick a quiet day.
4. Stop writes on the old system. Its Mollie webhook answers 503, so Mollie tries again later.
5. Remove the demo gestures. Export, import, check the counts.
6. Point the domain to the new site, with the new terms and privacy texts. Test one old QR code, one shared list and one payment.
7. Release the apps the same day. The Mac app comes along, or later if it is not good enough yet.
8. Keep the Convex export until guest claims stop. Then delete it.
9. Switch off the old system.
