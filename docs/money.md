# Money

Sponsoring, payments and emails. Keep the numbers exactly. All of this runs on the server.
Copy from `packages/features/sponsorships/src/`, unless a line says it is new.
Old files are in the tag `old-app`. Read one with `git show old-app:<path>`.

## Price
- 50 euro per gesture per year. A logo adds 10 euro per gesture.
- 1 to 10 gestures per payment. Euro only. The server sets the price.
- Sponsor name: 1 to 35 characters. Logo: PNG, JPEG or WebP, at most 2 MiB.
- Invoice: name, email and Belgian VAT number. The last two digits must equal 97 minus (first 8 digits mod 97).
- Copy from: `schema/pricing.ts`, `schema/vat.ts`, `schema/wizard.ts`

## One year
- One sponsor per gesture at a time. Unpaid and waiting ones count too.
- Approval starts the year: now plus 365 days.
- One reminder, 30 days before the end. Skip it if a renewal already waits.
- Copy from: `server/lifecycle.ts`, `server/sweeps.ts`

## Renewal (new)
- The old code made the same row longer. We do not. Here `settle.ts` is only a guide.
- A renewal is a new payment and a new row that waits (`slot = 'next'`). It starts when the current year ends.
- Name and logo stay the same, so it needs no new check. Want a change? The sponsor emails us and an admin changes it.
- The server signs the renew link. It works until the end date. No extra table.

## Mollie
- The webhook only gives us an id. Always fetch the payment from Mollie. Never trust the body.
- Unknown id, or not our payment: answer 200, do nothing. Mollie is down: answer 503, Mollie tries again.
- The same webhook can come twice. The result must be the same.
- Send our own payment id to Mollie, so a retry never creates a second payment.

| Case | Do |
|---|---|
| Paid in time | Sponsorship goes to review. A renewal waits for its year. |
| Failed, cancelled or expired | Gesture is free again |
| Wrong amount, not euro, or already paid back | Never go live. Mark `refund_needed`. |
| Paid late, all gestures still free | Bring them back |
| Paid late, some gestures taken | Bring back the free ones. Mark `refund_needed` for the price of the others. |
| Late renewal of an ended sponsorship | Mark `refund_needed` |
| Admin marked it paid, then Mollie is paid too | Mark `refund_needed` |
| Chargeback | Tell the admins once. They decide. |
| Admin rejects it | Gesture is free again. Mark `refund_needed` for its price. Email the sponsor why. |

- `refund_cents` says how much to give back. An admin does the refund in Mollie.
- Copy from: `server/settle.ts`, `apps/site/src/server/mollie-webhook.ts`. The tests in `packages/testing/workers/sponsorships/service/settle.test.ts` show every case.

## Emails
- Everyone: sign-in code.
- Sponsor: payment received, live, rejected, reminder.
- Admin: new sponsorship to check, refund needed, chargeback.
