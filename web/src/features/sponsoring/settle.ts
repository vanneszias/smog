import { logError } from "../../log";
import { logChange } from "../admin/log";
import { mailChargeback, mailPaymentTaken, mailRefundNeeded } from "./emails";
import { centsOf, getMolliePayment, type MolliePayment } from "./mollie";
import { setOwed } from "./owed";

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
      RETURNING id, amount_cents AS amountCents, charged_back_cents AS chargedBackCents`,
    )
    .bind(mollie.id, typeof paymentId === "string" ? paymentId : null)
    .first<{ id: string; amountCents: number; chargedBackCents: number }>();
  return found ?? undefined;
}

/**
 * The money is in. Every gesture that is still free goes to review, and a renewal
 * waits for its year. The price of the others must go back. With `wrong` something is
 * not right with the money, so then nothing goes on.
 */
export async function takePayment(
  db: D1Database,
  id: string,
  {
    wrong,
    adminId,
  }: { wrong?: { owed: number; chargedBack: number }; adminId?: string },
): Promise<boolean> {
  const now = Date.now();
  const owed = wrong?.owed ?? null;
  const waits =
    "(SELECT status FROM payment WHERE id = ?1) IN ('open', 'failed')";
  const toOwe = `coalesce(?2,
    amount_cents * (SELECT count(*) FROM sponsorship WHERE payment_id = ?1 AND status = 'ended')
      / (SELECT count(*) FROM sponsorship WHERE payment_id = ?1),
    amount_cents)`;
  const runs = `FROM sponsorship AS running
    WHERE running.gesture_id = mine.gesture_id AND running.slot = 'current'
      AND running.status = 'approved' AND running.ends_at = mine.starts_at`;
  const [, , , taken] = await db.batch([
    // An admin can have changed the name or logo after this renewal ended unpaid.
    db
      .prepare(
        `UPDATE sponsorship AS mine
        SET (display_name, logo) = (SELECT running.display_name, running.logo ${runs})
        WHERE payment_id = ?1 AND ${waits} AND slot = 'next' AND end_reason = 'unpaid'
          AND EXISTS (SELECT 1 ${runs})`,
      )
      .bind(id),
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
          AND (slot = 'current' OR EXISTS (SELECT 1 ${runs}))`,
      )
      .bind(id, owed),
    db
      .prepare(
        `UPDATE sponsorship SET status = 'ended', end_reason = 'unpaid'
        WHERE payment_id = ?1 AND status = 'unpaid' AND ${waits}`,
      )
      .bind(id),
    db
      .prepare(
        `UPDATE payment SET paid_at = ?3, marked_paid_at = ?4,
          ${setOwed(toOwe, "?5", "?2 IS NOT NULL")}
        WHERE id = ?1 AND status IN ('open', 'failed') RETURNING id`,
      )
      .bind(id, owed, now, adminId ? now : null, wrong?.chargedBack ?? 0),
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
async function refundDouble(
  db: D1Database,
  id: string,
  { owed, chargedBack }: { owed: number; chargedBack: number },
) {
  const changed = await db
    .prepare(
      `UPDATE payment SET paid_at = max(?3, paid_at + 1), ${setOwed("owed_cents + ?2", "?4")}
      WHERE id = ?1 AND marked_paid_at = paid_at RETURNING refund_cents AS cents`,
    )
    .bind(id, owed, Date.now(), chargedBack)
    .first<{ cents: number }>();
  if (changed?.cents) await mailRefundNeeded(db, id);
}

/**
 * What the bank took back in total, so the same message twice changes nothing. It can
 * also go down, when the bank reverses it. That only counts when nobody changed what we
 * had `seen`, because an answer of Mollie can be old.
 */
async function noteChargeback(
  db: D1Database,
  id: string,
  cents: number,
  seen: number,
) {
  const changed = await db
    .prepare(
      `UPDATE payment SET ${setOwed("owed_cents", "?2")},
        charged_back_at = CASE WHEN ?2 > 0 THEN coalesce(charged_back_at, ?4) END
      WHERE id = ?1 AND paid_at IS NOT NULL
        AND (?2 >= charged_back_cents OR charged_back_cents = ?3)
        AND (?2 <> charged_back_cents OR (?2 > 0) = (charged_back_at IS NULL))
      RETURNING refund_cents AS toRefund`,
    )
    .bind(id, cents, seen, Date.now())
    .first<{ toRefund: number }>();
  if (!changed) return;
  if (cents >= seen) await mailChargeback(db, id);
  else if (changed.toRefund) await mailRefundNeeded(db, id);
}

/** Does what the money docs say for a payment that we just read from Mollie. */
export async function settle(db: D1Database, mollie: MolliePayment) {
  const ours = await findOurs(db, mollie);
  if (!ours) {
    logError("[mollie] Not a payment of ours:", mollie.id);
    return;
  }
  const { id, amountCents, chargedBackCents: seen } = ours;
  let chargedBack = centsOf(mollie.amountChargedBack);

  if (mollie.status === "paid") {
    const paid = centsOf(mollie.amount);
    const refunded = centsOf(mollie.amountRefunded);
    const isRight =
      mollie.amount.currency === "EUR" &&
      paid === amountCents &&
      refunded + chargedBack === 0;
    const wrong = { owed: Math.max(0, paid - refunded), chargedBack };
    const isTaken = await takePayment(db, id, isRight ? {} : { wrong });
    if (!isTaken) await refundDouble(db, id, wrong);
  } else if (["failed", "canceled", "expired"].includes(mollie.status)) {
    await dropPayment(db, id);
  }
  if (chargedBack < seen) {
    // Did the bank reverse it, or is this an old answer? So we ask again.
    const fresh = await getMolliePayment(mollie.id);
    if (!fresh) return;
    chargedBack = centsOf(fresh.amountChargedBack);
  }
  await noteChargeback(db, id, chargedBack, seen);
}
