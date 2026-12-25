# Rules

Everything except sponsoring, which is in [money](money.md). Keep the numbers exactly. All of this runs on the server.
Old files are in the tag `old-app`. Read one with `git show old-app:<path>`.

## Search
- Weights: name 100, keyword 50, category 30, description 10.
- Match: exact 1000, starts with 500, whole word 250, typo 150.
- Score is weight times match. For a typo, also times the similarity.
- Direct hits: compare with every published gesture. No search index.
- Typos: only from 3 characters, with fewer than 5 direct hits, and a similarity of 0.6 or more.
- Typos: compare with every name, keyword and category, not the description. They come after the direct hits.
- No translation? Search and show the Dutch text.
- At most 50 results. We read the first 100 characters of a search.
- Copy from: `packages/features/gestures/src/` (`ranking.ts`, `normalize-query.ts`)

## Gestures
- Slug: no accents, lowercase, dashes, at most 80 characters. A double gets `-2`, then `-3`. It never changes.
- A gesture that was ever sponsored cannot be deleted. Unpublish it instead. A checkout that was never paid counts too, until we delete it after 30 days.
- Copy from: `packages/utils/src/text.ts`

## Videos
- An MP4 with H.264 and AAC, at most 1080 high. Everyone can open it.
- An admin can upload an MP4 or MOV under 100 MB and up to 60 seconds. We look at the file itself, and convert it.
- Another video gets another address, so browsers and apps can keep one forever.

## Lists
- At most 100 lists per person, 500 gestures per list. Name 80 characters, description 280.
- Favorites and lessons do not count for the 100 lists. Favorites have no 500 limit.
- Lists of a guest from the old app join an account once, and also above the 100. The first account that signs in on that phone gets them. Asking for them: 60 times per network, per 10 minutes.
- Copy from: `packages/features/lists/src/schema.ts`

## Teaching
- Only for teachers and admins, on the server too. The drawings can be someone else's work, so print their name.
- Every teacher can read every lesson. Only the maker or an admin can change it. A lesson has no view link.
- A drawing is a PNG or JPEG, at most 512 KB and 1200 pixels. We look at the file itself.
- A PDF has at most 150 gestures and 15 MB of drawings.

## Sign-in
- Code: 6 digits, valid 5 minutes, stored hashed with our secret. It works once, and stops after 3 wrong tries.
- Per 10 minutes: 5 codes and 10 tries per email address, 60 codes and 60 tries per network.
- A session lasts 90 days, and starts again when you use it.
- The answer never tells if an account exists.
- Google and Apple: first we look for their id, then for the email address, else we make an account. We only believe an address they checked. A teacher or admin whose Google address is not Gmail or from a school or company at Google uses an emailed code. The name only fills an empty one.
- Going to Google or Apple: 60 times per network, per 10 minutes. You have 15 minutes to come back, in the same browser.
- An app gets a code at the end. It works once, for 2 minutes, and only with the secret of that app. At most 60 tries per network, per 10 minutes.
- An admin can do everything a teacher can.
- Copy from: `packages/auth/src/server.ts`

## Deleting an account
The same rules count when an admin deletes a user.
- Favorites, lists and sessions go. Payments and sponsorships stay.
- Lessons stay: move them to an admin first, in the same batch.
- The last admin cannot be deleted.
- Someone who used Apple: we ask Apple to end the link. When that fails, the account still goes.

## Jobs (UTC)
- Every hour: payments open for over 24 hours. Ask Mollie first, then settle or cancel.
- 00:00: end what ran out and start the waiting renewal, both or neither.
- 03:15: delete expired sessions and codes, log entries older than 3 years, requests that were never paid after 30 days, when Mollie says so too (see [money](money.md)), withdrawals without a payment 30 days after an admin handled them, drawings that no note uses, logos that no sponsorship uses, videos that no gesture uses, and uploads that broke off. A file younger than a day stays. A video copied from Mux always stays: its name does not start with `smog-`.
- 08:00: send reminders.
- Copy from: `packages/jobs/src/cron.ts`, `packages/db/src/retention.ts`
