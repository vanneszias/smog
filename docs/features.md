# Features

What the first version does. Unstyled, but everything works.

## For everyone

| Feature | Web | iOS | Android |
|---|---|---|---|
| Search, typos allowed | yes | yes | yes |
| Browse by category | yes | yes | yes |
| Gesture page: looping video, description, keywords | yes | yes | yes |
| Tip to take a SMOG course | yes | yes | yes |
| Share a gesture | yes | yes | yes |
| QR code for a gesture | yes | no | no |
| Dutch, English, French | yes | yes | yes |
| Favorites, also without an account | yes | yes | yes |
| Lists, with an account | yes | yes | yes |
| Share a list with a view link | yes | yes | yes |
| Open a shared list | yes | yes | yes |
| Sign in: emailed code, Google, Apple | yes | yes | yes |
| Change name and language, delete account | yes | yes | yes |
| Read loaded gestures offline (no video) | no | yes | yes |
| See the sponsor at the end of a video | yes | yes | yes |
| Sponsor a gesture | yes | opens web | opens web |

Favorites saved without an account join your account when you sign in.

## Web only

**Teachers**
- Private notes and drawings per gesture, with the name of who drew them.
- A lesson is a list that every teacher can see. The apps show it as a list.
- One PDF, with or without the notes, for at most 150 gestures.

**Sponsors**
- Pick 1 to 10 gestures, add a name and a logo, pay with Mollie.
- An admin checks it. Then it is live for a year.
- One reminder email per payment, with a link to renew. The name and logo stay the same.
- Withdraw within 14 days, without an account. An admin looks at it.

**Admins**
- Gestures and categories.
- Sponsorships and payments: approve, reject, stop, fix the name or logo, handle a withdrawal.
- Users and roles.
- Log of what admins did.

## Not in this version

Passwords, email links and passkeys. Edit links for lists. Lesson sections. Translator tools and extra languages. Spoken audio. Statistics. Theme choice. Recent searches. Related gestures. Bulk editing. CSV export. Bans. Maintenance mode.

## Before launch

- The new privacy and terms texts are in `web/src/features/legal/`, on `/privacy` and `/terms`. The Dutch text counts. Change what we keep, or for how long? Change the texts and the date in `legal.ts` too.
- Someone who wants a copy of their data sends an email. We answer by hand, within a month.
- What to fill in at the stores is in [store privacy](store-privacy.md).
