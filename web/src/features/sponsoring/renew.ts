import type { Locale } from "../../locales";
import { Refused } from "../refused";
import { isTaken, openCheckout } from "./checkout";
import { canPay, getMolliePayment } from "./mollie";
import { isPaymentKey } from "./payment-links";
import { pricePerGesture, year } from "./rules";
import { settle } from "./settle";
import { sponsorTexts } from "./texts";

/** What still runs of a payment. The link is for all of it. */
const tables = `sponsorship AS mine
  JOIN gesture ON gesture.id = mine.gesture_id
  JOIN payment AS paid ON paid.id = mine.payment_id
  LEFT JOIN sponsorship AS waiting ON waiting.gesture_id = gesture.id
    AND waiting.slot = 'next' AND waiting.status <> 'ended'
  LEFT JOIN payment AS renewal ON renewal.id = waiting.payment_id`;
const runs = `paid.id = ?1 AND mine.status = 'approved' AND mine.slot = 'current'
  AND mine.ends_at > ?2`;
// With an unpaid one that waits, the table refuses a second one.
const canRenew = `${runs} AND gesture.published = 1
  AND waiting.status IS NOT 'approved'`;

type Running = {
  sponsorName: string;
  hasLogo: number;
  endsAt: number;
  gesture: string;
  published: number;
  waitsFor: string | null; // the payment of its renewal
};

/** Someone started to renew and did not pay yet. Then they go on with that payment. */
const findUnpaid = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT renewal.id, renewal.mollie_id AS mollieId, renewal.amount_cents AS amountCents
      FROM ${tables} WHERE ${runs} AND waiting.status = 'unpaid'
      ORDER BY renewal.created_at, renewal.id LIMIT 1`,
    )
    .bind(id, Date.now())
    .first<{ id: string; mollieId: string | null; amountCents: number }>();

/** What the page of a renew link shows. Too late? Then nothing. */
export async function getRenewal(
  db: D1Database,
  paymentId: string,
  key: string,
  locale: Locale,
) {
  if (!isPaymentKey("renew", paymentId, key)) throw new Refused("not_found");
  const unpaid = await findUnpaid(db, paymentId);
  const { results } = await db
    .prepare(
      `SELECT mine.display_name AS sponsorName, mine.logo IS NOT NULL AS hasLogo,
        mine.ends_at AS endsAt, waiting.payment_id AS waitsFor, gesture.published,
        (SELECT name FROM gesture_text WHERE gesture_id = gesture.id
          AND locale IN (?3, 'nl') ORDER BY locale = 'nl' LIMIT 1) AS gesture
      FROM ${tables} WHERE ${runs} AND (gesture.published = 1 OR waiting.id IS NOT NULL)
      ORDER BY gesture.slug`,
    )
    .bind(paymentId, Date.now(), locale)
    .all<Running>();
  const [first] = results;
  if (!first) return null;
  const gestures = results.filter((row) =>
    unpaid ? row.waitsFor === unpaid.id : !row.waitsFor,
  );
  const price = gestures
    .map((row) => pricePerGesture(Boolean(row.hasLogo)))
    .reduce((sum, cents) => sum + cents, 0);
  const amountCents = unpaid?.amountCents ?? price;
  return { sponsorName: first.sponsorName, gestures, amountCents };
}

async function continueRenewal(
  db: D1Database,
  mollieId: string | null,
): Promise<string> {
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
  if (!isPaymentKey("renew", id, key)) throw new Refused("not_found");
  if (!canPay()) throw new Refused("no_payments");
  const unpaid = await findUnpaid(db, id);
  if (unpaid) return continueRenewal(db, unpaid.mollieId);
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
    if (!isTaken(error)) throw error;
    const other = await findUnpaid(db, id); // two tabs at once
    return continueRenewal(db, other?.mollieId ?? null);
  }
  if (!payment) throw new Refused("changed"); // it is over, or renewed already
  const description = sponsorTexts[payment.locale].renewalPayment;
  return openCheckout(db, { id: paymentId, ...payment }, description, here);
}
