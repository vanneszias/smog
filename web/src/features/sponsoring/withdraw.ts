import type { withdrawal } from "../../db/schema";
import type { Locale } from "../../locales";
import { logChange } from "../admin/log";
import { checkLimits, networkOf } from "../limits";
import { Refused } from "../refused";
import { mailRefundNeeded, mailWithdrawal } from "./emails";
import { type Found, ofPayment } from "./find";
import { formatDate, formatMoney } from "./format";
import { isPaymentKey } from "./payment-links";
import { inReview, isOfIt, owePrice, renewsIt, stops } from "./review";
import { day, WithdrawalInput } from "./rules";

// The law gives a consumer 14 days to change their mind. We take every withdrawal and
// confirm it at once. An admin looks who has this right, so nothing stops by itself.

export type Withdrawal = typeof withdrawal.$inferSelect;
export type WithdrawLink = { id: string; key: string };

const maxPerNetwork = 10; // a day
const maxPerAddress = 3;
const maxPerLink = 5;

/** The paid payment of a link from our email. Nothing when the link is not right. */
async function openLink(
  db: D1Database,
  { id, key }: WithdrawLink,
  locale: Locale,
) {
  if (!isPaymentKey("withdraw", id, key)) return null;
  const rows = await ofPayment(db, id, locale);
  const payment = rows[0]?.payment;
  return payment?.paidAt ? { payment, rows } : null;
}

/** What the page shows for a link: only what is in the same email already. */
export async function getWithdrawal(
  db: D1Database,
  link: WithdrawLink,
  locale: Locale,
) {
  const found = await openLink(db, link, locale);
  if (!found) return null;
  const { payment, rows } = found;
  return {
    name: payment.name,
    email: payment.email,
    gestures: rows.map((row) => row.gesture.name).join(", "),
    paidOn: formatDate(payment.paidAt ?? 0, locale),
    price: formatMoney(payment.amountCents, locale),
  };
}

/**
 * Without a link we never look if the address or the payment exists, so the answer
 * cannot tell. With the same link and address it counts once.
 */
export async function sendWithdrawal(
  db: D1Database,
  typed: { name: string; email: string; about?: string; link?: WithdrawLink },
  locale: Locale,
  ip: string,
): Promise<{ sentAt: number; mail: "sent" | "failed" | "before" }> {
  const { data: input } = WithdrawalInput.safeParse(typed);
  if (!input) throw new Refused("bad_form");
  const { name, email } = input;
  const { link } = typed;
  if (link && !(await openLink(db, link, locale))) {
    throw new Refused("not_found");
  }
  const about = link ? null : input.about;
  if (about === undefined) throw new Refused("bad_form");

  // A link has its own count, so nobody can use up the tries of someone else.
  await checkLimits(
    {
      [`withdrawals ${networkOf(ip)}`]: maxPerNetwork,
      ...(link
        ? { [`withdrawals of ${link.id}`]: maxPerLink }
        : { [`withdrawals to ${email}`]: maxPerAddress }),
    },
    24 * 60,
    "too_many_withdrawals",
  );

  const id = crypto.randomUUID();
  const now = Date.now();
  const made = await db
    .prepare(
      `INSERT INTO withdrawal (id, payment_id, name, email, about, created_at)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE NOT EXISTS (
        SELECT 1 FROM withdrawal
        WHERE payment_id = ?2 AND email = ?4 AND about IS NULL)`,
    )
    .bind(id, link?.id ?? null, name, email, about, now)
    .run();
  if (!made.meta.changes) {
    const sentAt = await db
      .prepare(
        "SELECT created_at FROM withdrawal WHERE payment_id = ?1 AND email = ?2 AND about IS NULL",
      )
      .bind(link?.id, email)
      .first<number>("created_at");
    return { sentAt: sentAt ?? now, mail: "before" };
  }
  const isMailed = await mailWithdrawal(
    db,
    { name, email, about, paymentId: link?.id ?? null, createdAt: now },
    locale,
  );
  return { sentAt: now, mail: isMailed ? "sent" : "failed" };
}

// From here only for admins. The pages check that.

export type OpenWithdrawal = Withdrawal & { rows: Found[] };

/** What an admin still has to do, the oldest first. */
export async function findOpenWithdrawals(
  db: D1Database,
  locale: Locale,
): Promise<OpenWithdrawal[]> {
  const { results } = await db
    .prepare(
      `SELECT id, payment_id AS paymentId, name, email, about, created_at AS createdAt,
        handled_at AS handledAt, refunded
      FROM withdrawal WHERE handled_at IS NULL ORDER BY created_at LIMIT 100`,
    )
    .all<Withdrawal>();
  return Promise.all(
    results.map(async (row) => ({
      ...row,
      rows: row.paymentId ? await ofPayment(db, row.paymentId, locale) : [],
    })),
  );
}

/** Someone came without a link, and the admin found the payment. */
export async function linkWithdrawal(
  db: D1Database,
  adminId: string,
  id: string,
  paymentId: string,
) {
  const [changed] = await db.batch([
    db
      .prepare(
        `UPDATE withdrawal SET payment_id = ?2
        WHERE id = ?1 AND handled_at IS NULL AND about IS NOT NULL
          AND EXISTS (SELECT 1 FROM payment WHERE id = ?2 AND paid_at IS NOT NULL)`,
      )
      .bind(id, paymentId),
    logChange(db, adminId, "withdrawal.link", id),
  ]);
  if (!changed?.meta.changes) throw new Refused("changed");
}

// One time for each payment, also when it has two withdrawals or gets two clicks.
const canRefund = `EXISTS (SELECT 1 FROM withdrawal
    WHERE payment_id = ?1 AND handled_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM withdrawal WHERE payment_id = ?1 AND refunded = 1)`;
/**
 * What we did not give back yet. A gesture that was rejected or never went on is in
 * `owed_cents` already, and so is a renewal that was stopped before its year.
 */
const notOwed = `(mine.status IN ('review', 'approved') OR mine.end_reason = 'expired'
  OR mine.end_reason = 'cancelled' AND mine.slot = 'current')`;

/**
 * Stops all of a payment, with a renewal that waits for it, and all its money must go
 * back. This also closes the other open withdrawals of that payment.
 */
export async function refundWithdrawal(
  db: D1Database,
  adminId: string,
  paymentId: string,
) {
  const [refunds, , changed] = await db.batch<{ id: string; cents: number }>([
    owePrice(
      db,
      paymentId,
      `${canRefund} AND (${isOfIt} AND ${notOwed}
        OR mine.status = 'approved' AND ${renewsIt})`,
    ),
    db
      .prepare(
        `UPDATE sponsorship AS mine SET status = 'ended', end_reason = 'cancelled'
        WHERE ${canRefund} AND (${inReview} OR ${stops})`,
      )
      .bind(paymentId),
    db
      .prepare(
        `UPDATE withdrawal SET handled_at = ?2, refunded = 1
        WHERE payment_id = ?1 AND handled_at IS NULL`,
      )
      .bind(paymentId, Date.now()),
    logChange(db, adminId, "withdrawal.refund", paymentId),
  ]);
  if (!changed?.meta.changes) throw new Refused("changed");
  for (const refund of refunds?.results ?? []) {
    if (refund.cents) await mailRefundNeeded(db, refund.id);
  }
}

/** For a company, someone who is too late, or a payment that we cannot find. */
export async function closeWithdrawal(
  db: D1Database,
  adminId: string,
  id: string,
) {
  const [changed] = await db.batch([
    db
      .prepare(
        "UPDATE withdrawal SET handled_at = ?2 WHERE id = ?1 AND handled_at IS NULL",
      )
      .bind(id, Date.now()),
    logChange(db, adminId, "withdrawal.close", id),
  ]);
  if (!changed?.meta.changes) throw new Refused("changed");
}

/** Every night. One with a payment stays as long as that payment. */
export const deleteOldWithdrawals = (db: D1Database) =>
  db
    .prepare(
      "DELETE FROM withdrawal WHERE payment_id IS NULL AND handled_at < ?1",
    )
    .bind(Date.now() - 30 * day)
    .run();
