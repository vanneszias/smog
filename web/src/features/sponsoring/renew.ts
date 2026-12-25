import type { Locale } from "../../locales";
import { Refused } from "../refused";
import { isTaken, openCheckout } from "./checkout";
import { canPay, getMolliePayment } from "./mollie";
import { isRenewKey } from "./renew-link";
import { pricePerGesture, year } from "./rules";
import { settle } from "./settle";
import { sponsorTexts } from "./texts";

/** What still runs of a payment and can go on. The link is for all of it. */
const tables = `sponsorship AS mine
  JOIN gesture ON gesture.id = mine.gesture_id AND gesture.published = 1
  JOIN payment AS paid ON paid.id = mine.payment_id
  LEFT JOIN sponsorship AS waiting ON waiting.gesture_id = gesture.id
    AND waiting.slot = 'next' AND waiting.status = 'approved'`;
const runs = `paid.id = ?1 AND mine.status = 'approved' AND mine.slot = 'current'
  AND mine.ends_at > ?2`;
const canRenew = `${runs} AND waiting.id IS NULL`;

type Running = {
  sponsorName: string;
  hasLogo: number;
  endsAt: number;
  gesture: string;
  isRenewed: number;
};

/** What the page of a renew link shows. Too late? Then nothing. */
export async function getRenewal(
  db: D1Database,
  paymentId: string,
  key: string,
  locale: Locale,
) {
  if (!isRenewKey(paymentId, key)) throw new Refused("not_found");
  const { results } = await db
    .prepare(
      `SELECT mine.display_name AS sponsorName, mine.logo IS NOT NULL AS hasLogo,
        mine.ends_at AS endsAt, waiting.id IS NOT NULL AS isRenewed,
        (SELECT name FROM gesture_text WHERE gesture_id = gesture.id
          AND locale IN (?3, 'nl') ORDER BY locale = 'nl' LIMIT 1) AS gesture
      FROM ${tables} WHERE ${runs} ORDER BY gesture.slug`,
    )
    .bind(paymentId, Date.now(), locale)
    .all<Running>();
  const [first] = results;
  if (!first) return null;
  const gestures = results.filter((row) => !row.isRenewed);
  const amountCents = gestures
    .map((row) => pricePerGesture(Boolean(row.hasLogo)))
    .reduce((sum, cents) => sum + cents, 0);
  return { sponsorName: first.sponsorName, gestures, amountCents };
}

/** Someone went back from Mollie and tries again. Then they can go on with that payment. */
async function continueRenewal(db: D1Database, id: string): Promise<string> {
  const mollieId = await db
    .prepare(
      `SELECT mollie_id FROM payment
      JOIN sponsorship AS waiting ON waiting.payment_id = payment.id
      JOIN sponsorship AS mine ON mine.gesture_id = waiting.gesture_id
      WHERE mine.payment_id = ?1 AND mine.status = 'approved' AND mine.slot = 'current'
        AND waiting.slot = 'next' AND waiting.status = 'unpaid'
      LIMIT 1`,
    )
    .bind(id)
    .first<string>("mollie_id");
  const mollie = mollieId && (await getMolliePayment(mollieId));
  if (!mollie) throw new Refused("renewal_waits");
  const checkoutUrl = mollie._links.checkout?.href;
  if (mollie.status === "open" && checkoutUrl) return checkoutUrl;
  await settle(db, mollie);
  throw new Refused("changed");
}

/** A new payment, and a new row that waits for each gesture. The rest stays the same. */
export async function startRenewal(
  db: D1Database,
  id: string,
  key: string,
  here: string,
): Promise<string> {
  if (!isRenewKey(id, key)) throw new Refused("not_found");
  if (!canPay()) throw new Refused("no_payments");
  const paymentId = crypto.randomUUID();
  const now = Date.now();
  let payment: { amountCents: number; locale: Locale } | undefined;
  try {
    const [made] = await db.batch<{ amountCents: number; locale: Locale }>([
      db
        .prepare(
          `INSERT INTO payment (id, amount_cents, email, name, company, invoice_name,
            invoice_email, vat_number, locale, created_at)
          SELECT ?3, sum(CASE WHEN mine.logo IS NULL THEN ?4 ELSE ?5 END), paid.email,
            paid.name, paid.company, paid.invoice_name, paid.invoice_email,
            paid.vat_number, paid.locale, ?2
          FROM ${tables} WHERE ${canRenew} GROUP BY paid.id
          RETURNING amount_cents AS amountCents, locale`,
        )
        .bind(
          id,
          now,
          paymentId,
          pricePerGesture(false),
          pricePerGesture(true),
        ),
      db
        .prepare(
          `INSERT INTO sponsorship
            (id, payment_id, gesture_id, display_name, logo, slot, starts_at, ends_at)
          SELECT lower(hex(randomblob(16))), ?3, gesture.id, mine.display_name,
            mine.logo, 'next', mine.ends_at, mine.ends_at + ?4
          FROM ${tables} WHERE ${canRenew}`,
        )
        .bind(id, now, paymentId, year),
    ]);
    payment = made?.results[0];
  } catch (error) {
    if (isTaken(error)) return continueRenewal(db, id);
    throw error;
  }
  if (!payment) throw new Refused("changed"); // it is over, or renewed already
  const description = sponsorTexts[payment.locale].renewalPayment;
  return openCheckout(db, { id: paymentId, ...payment }, description, here);
}
