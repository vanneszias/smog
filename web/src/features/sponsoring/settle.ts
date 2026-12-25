import { logError } from "../../log";
import { logChange } from "../admin/log";
import { mailChargeback, mailPaymentTaken, mailRefundNeeded } from "./emails";
import { centsOf, type MolliePayment } from "./mollie";

// The webhook, the hourly job and an admin can come here at the same moment. So every
// change is one batch, and each statement checks the state itself. Who comes second
// changes nothing. Emails only go out for a change that happened, and after it.

/** Our payment for one of Mollie, also when we could not save the id of Mollie. */
async function findOurs(db: D1Database, mollie: MolliePayment) {
  const { paymentId } = (mollie.metadata ?? {}) as { paymentId?: unknown };
  const found = await db
    .prepare(
      `UPDATE payment SET mollie_id = ?1
      WHERE mollie_id = ?1 OR (id = ?2 AND mollie_id IS NULL)
      RETURNING id, amount_cents AS amountCents`,
    )
    .bind(mollie.id, typeof paymentId === "string" ? paymentId : null)
    .first<{ id: string; amountCents: number }>();
  return found ?? undefined;
}

/**
 * The money is in. Every gesture that is still free goes to review, and a renewal
 * waits for its year. The price of the others must go back. With `refundCents`
 * something is wrong with the money, so then nothing goes on.
 */
export async function takePayment(
  db: D1Database,
  id: string,
  {
    refundCents = null,
    adminId,
  }: { refundCents?: number | null; adminId?: string },
): Promise<boolean> {
  const now = Date.now();
  const waits =
    "(SELECT status FROM payment WHERE id = ?1) IN ('open', 'failed')";
  const toRefund = `coalesce(?2,
    amount_cents * (SELECT count(*) FROM sponsorship WHERE payment_id = ?1 AND status = 'ended')
      / (SELECT count(*) FROM sponsorship WHERE payment_id = ?1),
    amount_cents)`;
  const [, , taken] = await db.batch([
    // A renewal only counts for the year it was made for. That year ends when it starts.
    db
      .prepare(
        `UPDATE sponsorship AS mine SET end_reason = NULL,
          status = CASE slot WHEN 'next' THEN 'approved' ELSE 'review' END
        WHERE payment_id = ?1 AND ${waits} AND ?2 IS NULL
          AND (status = 'unpaid' OR end_reason = 'unpaid')
          AND NOT EXISTS (
            SELECT 1 FROM sponsorship AS other
            WHERE other.gesture_id = mine.gesture_id AND other.slot = mine.slot
              AND other.status <> 'ended' AND other.id <> mine.id)
          AND (slot = 'current' OR EXISTS (
            SELECT 1 FROM sponsorship AS running
            WHERE running.gesture_id = mine.gesture_id AND running.slot = 'current'
              AND running.status = 'approved' AND running.ends_at = mine.starts_at))`,
      )
      .bind(id, refundCents),
    db
      .prepare(
        `UPDATE sponsorship SET status = 'ended', end_reason = 'unpaid'
        WHERE payment_id = ?1 AND status = 'unpaid' AND ${waits}`,
      )
      .bind(id),
    db
      .prepare(
        `UPDATE payment SET paid_at = ?3, marked_paid_at = ?4,
          refund_cents = ${toRefund},
          status = CASE WHEN ${toRefund} > 0 THEN 'refund_needed' ELSE 'paid' END
        WHERE id = ?1 AND status IN ('open', 'failed') RETURNING id`,
      )
      .bind(id, refundCents, now, adminId ? now : null),
    ...(adminId ? [logChange(db, adminId, "payment.paid", id)] : []),
  ]);
  if (!taken?.results.length) return false;
  await mailPaymentTaken(db, id);
  return true;
}

/** No money comes, so the gestures are free again. */
export async function dropPayment(db: D1Database, id: string) {
  await db.batch([
    db
      .prepare(
        `UPDATE sponsorship SET status = 'ended', end_reason = 'unpaid'
        WHERE payment_id = ?1 AND status = 'unpaid'
          AND (SELECT status FROM payment WHERE id = ?1) = 'open'`,
      )
      .bind(id),
    db
      .prepare(
        "UPDATE payment SET status = 'failed' WHERE id = ?1 AND status = 'open'",
      )
      .bind(id),
  ]);
}

/** An admin marked it paid, and now Mollie has money too. After this `paid_at` differs. */
async function refundDouble(db: D1Database, id: string, cents: number) {
  const { meta } = await db
    .prepare(
      `UPDATE payment SET status = 'refund_needed', paid_at = max(?3, paid_at + 1),
        refund_cents = min(amount_cents,
          ?2 + CASE status WHEN 'refund_needed' THEN refund_cents ELSE 0 END)
      WHERE id = ?1 AND marked_paid_at = paid_at`,
    )
    .bind(id, cents, Date.now())
    .run();
  if (meta.changes) await mailRefundNeeded(db, id);
}

async function noteChargeback(db: D1Database, id: string) {
  const { meta } = await db
    .prepare(
      "UPDATE payment SET charged_back_at = ?2 WHERE id = ?1 AND charged_back_at IS NULL",
    )
    .bind(id, Date.now())
    .run();
  if (meta.changes) await mailChargeback(db, id);
}

/** Does what the money docs say for a payment that we just read from Mollie. */
export async function settle(db: D1Database, mollie: MolliePayment) {
  const ours = await findOurs(db, mollie);
  if (!ours) {
    logError("[mollie] Not a payment of ours:", mollie.id);
    return;
  }
  const { id, amountCents } = ours;

  if (mollie.status === "paid") {
    const paid = centsOf(mollie.amount);
    const back = [mollie.amountRefunded, mollie.amountChargedBack]
      .map((amount) => (amount && centsOf(amount)) ?? 0)
      .reduce((sum, cents) => sum + cents, 0);
    // The table wants 1 cent or more, and never more than the price.
    const left = (paid ?? amountCents) - back;
    const refundCents = left > 0 ? Math.min(left, amountCents) : amountCents;
    const isRight = paid === amountCents && back === 0;

    const isTaken = await takePayment(db, id, {
      refundCents: isRight ? null : refundCents,
    });
    if (!isTaken) await refundDouble(db, id, refundCents);
  } else if (["failed", "canceled", "expired"].includes(mollie.status)) {
    await dropPayment(db, id);
  }
  if (mollie.amountChargedBack && Number(mollie.amountChargedBack.value) > 0) {
    await noteChargeback(db, id);
  }
}
