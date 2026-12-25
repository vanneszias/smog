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
      RETURNING id, amount_cents AS amountCents`,
    )
    .bind(mollie.id, typeof paymentId === "string" ? paymentId : null)
    .first<{ id: string; amountCents: number }>();
  return found ?? undefined;
}

/** What Mollie says about the money. All of these are totals. */
const moneyOf = ({
  amount,
  amountRefunded,
  amountChargedBack,
}: MolliePayment) => ({
  paid: centsOf(amount),
  refunded: centsOf(amountRefunded),
  chargedBack: centsOf(amountChargedBack),
});
type Money = ReturnType<typeof moneyOf>;

/**
 * The money is in. Every gesture that is still free goes to review, and a renewal
 * waits for its year. The price of the others must go back. With `wrong` something is
 * not right with the money, so then nothing goes on.
 */
export async function takePayment(
  db: D1Database,
  id: string,
  { wrong, adminId }: { wrong?: Money; adminId?: string },
): Promise<boolean> {
  const now = Date.now();
  const wrongCents = wrong?.paid ?? null;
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
      .bind(id, wrongCents),
    db
      .prepare(
        `UPDATE sponsorship SET status = 'ended', end_reason = 'unpaid'
        WHERE payment_id = ?1 AND status = 'unpaid' AND ${waits}`,
      )
      .bind(id),
    db
      .prepare(
        `UPDATE payment SET paid_at = ?3, marked_paid_at = ?4,
          ${setOwed({ owed: toOwe, refunded: "?5", chargedBack: "?6" })}
        WHERE id = ?1 AND status IN ('open', 'failed') RETURNING id`,
      )
      .bind(
        id,
        wrongCents,
        now,
        adminId ? now : null,
        wrong?.refunded ?? 0,
        wrong?.chargedBack ?? 0,
      ),
    ...(adminId ? [logChange(db, adminId, "payment.paid", id)] : []),
  ]);
  if (!taken?.results.length) return false;
  await mailPaymentTaken(db, id);
  if (wrong?.chargedBack) await mailChargeback(db, id);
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
async function refundDouble(db: D1Database, id: string, money: Money) {
  const set = setOwed({
    owed: "owed_cents + ?3",
    refunded: "refunded_cents + ?4", // until now, all of it was outside Mollie
    chargedBack: "?5",
  });
  const changed = await db
    .prepare(
      `UPDATE payment SET paid_at = max(?2, paid_at + 1), ${set}
      WHERE id = ?1 AND marked_paid_at = paid_at RETURNING refund_cents AS toRefund`,
    )
    .bind(id, Date.now(), money.paid, money.refunded, money.chargedBack)
    .first<{ toRefund: number }>();
  if (changed?.toRefund) await mailRefundNeeded(db, id);
  if (changed && money.chargedBack) await mailChargeback(db, id);
}

/**
 * Writes down what went back since. A refund only grows, so there the highest is right.
 * Mollie only knows its own part, so what went back by hand comes on top.
 * A chargeback can also be reversed, and an answer of Mollie can be old. So we look what
 * we have, ask Mollie after that, and only write when we still have the same.
 */
async function followMoney(db: D1Database, id: string, mollie: MolliePayment) {
  let latest: MolliePayment | undefined = mollie;
  for (let tries = 0; tries < 4; tries++) {
    const seen = await db
      .prepare(
        "SELECT charged_back_cents AS cents FROM payment WHERE id = ?1 AND paid_at IS NOT NULL",
      )
      .bind(id)
      .first<number>("cents");
    if (seen === null) return; // not paid yet
    if (tries > 0 || moneyOf(latest).chargedBack !== seen) {
      latest = await getMolliePayment(mollie.id);
      if (!latest) return;
    }
    const { refunded, chargedBack } = moneyOf(latest);
    const changed = await db
      .prepare(
        `UPDATE payment SET
          ${setOwed({ refunded: "max(refunded_cents, ?2 + refunded_by_hand_cents)", chargedBack: "?3" })}
        WHERE id = ?1 AND charged_back_cents = ?4 RETURNING refund_cents AS toRefund`,
      )
      .bind(id, refunded, chargedBack, seen)
      .first<{ toRefund: number }>();
    if (!changed) continue;
    if (chargedBack > seen) await mailChargeback(db, id);
    if (chargedBack < seen && changed.toRefund) await mailRefundNeeded(db, id);
    return;
  }
  throw new Error("This payment keeps changing"); // Mollie tells us again
}

/** No money comes any more. */
export const isOver = ({ status }: MolliePayment) =>
  ["failed", "canceled", "expired"].includes(status);

/** Does what the money docs say for a payment that we just read from Mollie. */
export async function settle(db: D1Database, mollie: MolliePayment) {
  const ours = await findOurs(db, mollie);
  if (!ours) {
    logError("[mollie] Not a payment of ours:", mollie.id);
    return;
  }
  const { id, amountCents } = ours;
  if (mollie.status === "paid") {
    const money = moneyOf(mollie);
    const isRight =
      mollie.amount.currency === "EUR" &&
      money.paid === amountCents &&
      money.refunded + money.chargedBack === 0;
    const isTaken = await takePayment(db, id, isRight ? {} : { wrong: money });
    if (!isTaken) await refundDouble(db, id, money);
  } else if (isOver(mollie)) {
    await dropPayment(db, id);
  }
  await followMoney(db, id, mollie);
}
