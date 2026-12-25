# Money

Sponsoring, payments and emails. Keep the numbers exactly. All of this runs on the server.
Copy from `packages/features/sponsorships/src/`, unless a line says it is new.
Old files are in the tag `old-app`. Read one with `git show old-app:<path>`.

## Price
- 50 euro per gesture per year. A logo adds 10 euro per gesture.
- 1 to 10 gestures per payment. Euro only. The server sets the price.
- Sponsor name: 1 to 35 characters. Logo: PNG, JPEG or WebP (not animated), at most 2 MiB and 2000 pixels wide or high.
- Invoice: name, email and Belgian VAT number. The last two digits must equal 97 minus (first 8 digits mod 97).
- Copy from: `schema/pricing.ts`, `schema/vat.ts`, `schema/wizard.ts`

## One year
- One sponsor per gesture at a time. Unpaid and waiting ones count too.
- An unpaid checkout holds its gestures for a day at most. So at most 10 checkouts per network per day.
- An unpublished gesture cannot be sponsored or approved.
- An admin decides once per payment: approve or reject all its gestures in review. They share one name, one logo and one start. Is one of them unpublished? Then nothing is approved.
- Approval starts the year: now plus 365 days.
- One reminder per payment, 30 days before the end. Leave out a gesture with a renewal that waits.
- An admin can stop a payment that is live. That also ends its waiting renewal. The running year is not paid back.
- Old imported sponsorships can miss their payment. Fix or stop them one at a time. They get no reminder.
- Copy from: `server/lifecycle.ts`, `server/sweeps.ts`

## Renewal (new)
- The old code made the same row longer. We do not. Here `settle.ts` is only a guide.
- A renewal is a new payment, with a new row that waits (`slot = 'next'`) for each gesture of the old one that still runs and is published. It starts when the current year ends.
- That happens at 00:00, and its 365 days count from then. An unpaid renewal ends at that moment too.
- Between the end date and 00:00 a paid renewal shows already. Without one the sponsor is gone at the end date.
- Someone started to renew and did not pay yet? Then the link goes on with that payment, its gestures and its price.
- A renewal that is paid late takes the name and logo of now, not those of when it was started.
- Name and logo stay the same, so it needs no new check. Want a change? The sponsor emails us and an admin changes it, also in a renewal that waits.
- The server signs the renew link, one per payment. It works until the end date. No extra table.

## Withdrawing (new)
- A consumer can withdraw until 14 days after the day of payment, also from a renewal. The law gives the words: "Hier de overeenkomst herroepen" and "Herroeping bevestigen" (Code of Economic Law, VI.61/2).
- The page `/sponsor/withdraw` is in the footer of every page, and needs no account. The email after paying has a signed link that knows the payment. That key never works for a renewal, or the other way around.
- Without the link we take what they type, and never look if it exists. So the answer cannot tell. An admin picks the payment.
- Everyone gets a confirmation at once, with what they sent and when. The admins get a notice. The same link and address count once: a second time only sends the confirmation again, with the first time in it. Closed without a refund? Then it is a new one.
- What they type cannot hold a link (`://` or `www.`), because it goes in an email to any address.
- Nothing stops by itself: only a consumer has this right. An admin sees if it was in time and if there is a VAT number, and then:
  - stops all of that payment, also when it runs, with a renewal that waits. All money that did not go back yet gets `refund_needed`. Once per payment, and never more than came in.
  - An imported, rejected one: we do not know if the old app gave the money back. Then nothing changes here. The admin looks in Mollie and closes it.
  - or closes it without a refund, for example for a company. Then the admin emails them why.
- Per day: 10 withdrawals per network, 5 per link, and 3 confirmations per typed address. Above those 3 it still counts, but no email goes out and the page says so.
- The admin sees at most 100 open ones, those with a payment first, and the total.

## Never paid (new)
- 30 days after it was made, a request that was never paid is deleted, with its payment. Only a `failed` payment without any money, and gestures that all ended as `unpaid` or `cancelled` (an unpaid renewal that an admin stopped).
- We ask Mollie first. Paid there after all? Then it counts as a late payment. Still open there? Then we wait. Mollie is down? Then tomorrow again. Mollie does not know it? Then we may have another key, so we keep it, and one line in the log says how many.
- A webhook for a deleted payment gets 200, and a line in the log.

## Mollie
- The webhook only gives us an id. Always fetch the payment from Mollie. Never trust the body.
- Unknown id, or not our payment: answer 200, do nothing. Mollie is down: answer 503, Mollie tries again.
- The same webhook can come twice. The result must be the same.
- Send our own payment id to Mollie, so a retry never creates a second payment.

| Case | Do |
|---|---|
| Paid in time | Sponsorship goes to review. A renewal waits for its year. |
| Failed, cancelled or expired | Gesture is free again |
| Wrong amount, not euro, or money already went back | Never go live. Mark `refund_needed` for what we still hold, also when that is more than the price. Nothing left? Then `refunded`, and no email that promises money. |
| Paid late, all gestures still free | Bring them back |
| Paid late, some gestures taken | Bring back the free ones. Mark `refund_needed` for the price of the others. |
| Late renewal of an ended or stopped sponsorship | Mark `refund_needed` for the gestures that cannot go on |
| Admin marked it paid, then Mollie is paid too | Mark `refund_needed` for that money, on top of what must go back already |
| Chargeback | Tell the admins once. They decide. What the bank took goes off what we still must give back, also when it is only a part. Nothing left? Then `refunded`. |
| Chargeback reversed | Forget it. Must money go back again? Then mark `refund_needed`. |
| Admin rejects it | Gestures are free again. Mark `refund_needed` for their price, on top of what must go back already. Email the sponsor why. |
| Admin rejects it after a chargeback | The same, but only refund what the bank left. |
| Admin stops it | Gestures are free again. Mark `refund_needed` for a paid renewal that waits. |

- We store facts. `owed_cents`: must go back in total, it never goes down. `refunded_cents`: went back. `refunded_by_hand_cents`: the part of it that did not go through Mollie, so Mollie's own total comes on top. `charged_back_cents`: the bank took it. `refund_cents` is what is left, and the status follows from it. It can be more than the price, when someone paid too much or twice.
- An admin gives money back in Mollie. Mollie tells us, so that closes it. Another way? Then the admin marks it as refunded. We ask Mollie first, and only what is left after that is by hand. Mollie is down? Then try later.
- An answer of Mollie can be old. Is the chargeback not what we have? Then we ask again before we write.
- An admin marks it as paid? Then we ask Mollie first, and stop the payment there.
- A sponsor also gets the email "payment received" when we give some or all of it back.
- Copy from: `server/settle.ts`, `apps/site/src/server/mollie-webhook.ts`. The tests in `packages/testing/workers/sponsorships/service/settle.test.ts` show every case.

## Emails
- Everyone: sign-in code.
- Sponsor: payment received (also says how to withdraw), live, rejected, reminder.
- Who withdraws: a confirmation.
- One email per payment, with the names of the gestures.
- Admin: new sponsorship to check, refund needed, chargeback, a withdrawal, and a paid renewal that wants an invoice. Other renewals need nothing, so no email.
- An email that fails goes in the log. Only a reminder is tried again, the next day.
