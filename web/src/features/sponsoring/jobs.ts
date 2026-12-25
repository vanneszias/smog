import { logError } from "../../log";
import { mailReminder } from "./emails";
import {
  cancelMolliePayment,
  canPay,
  getMolliePayment,
  type MolliePayment,
} from "./mollie";
import { day, year } from "./rules";
import { dropPayment, settle } from "./settle";

/** Asks Mollie first. Is it still open there? Then we stop it, there and here. */
async function finish(db: D1Database, id: string, mollieId: string | null) {
  let mollie: MolliePayment | undefined;
  if (mollieId) {
    mollie = await getMolliePayment(mollieId);
    if (mollie?.isCancelable) {
      // It can be paid just now. Then the webhook comes, and that is a late payment.
      const cancelled = await cancelMolliePayment(mollieId).catch((error) =>
        logError("[sponsoring] Failed to cancel a payment:", error),
      );
      mollie = cancelled ?? mollie;
    }
  }
  if (mollie) await settle(db, mollie);
  await dropPayment(db, id); // does nothing when it is settled
}

/** Every hour: a checkout holds its gestures for a day at most. */
export async function finishOldPayments(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT id, mollie_id AS mollieId FROM payment
      WHERE status = 'open' AND created_at < ?1 ORDER BY created_at LIMIT 100`,
    )
    .bind(Date.now() - day)
    .all<{ id: string; mollieId: string | null }>();
  if (!results.length || !canPay()) return;
  for (const { id, mollieId } of results) {
    try {
      await finish(db, id, mollieId);
    } catch (error) {
      logError("[sponsoring] Failed to finish a payment:", error); // next hour again
    }
  }
}

/**
 * At midnight, in one batch: what ran out ends, and a paid renewal starts. It gets a
 * full year from now. An unpaid renewal ends too, so it can never go on with a year
 * of someone else.
 */
export async function endAndRenew(db: D1Database) {
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `UPDATE sponsorship SET status = 'ended', end_reason = 'expired'
        WHERE status = 'approved' AND slot = 'current' AND ends_at <= ?1`,
      )
      .bind(now),
    db.prepare(
      `UPDATE sponsorship AS mine SET status = 'ended', end_reason = 'unpaid'
      WHERE slot = 'next' AND status = 'unpaid' AND NOT EXISTS (
        SELECT 1 FROM sponsorship AS running
        WHERE running.gesture_id = mine.gesture_id AND running.slot = 'current'
          AND running.status = 'approved' AND running.ends_at = mine.starts_at)`,
    ),
    db
      .prepare(
        `UPDATE sponsorship AS mine SET slot = 'current', starts_at = ?1, ends_at = ?2
        WHERE slot = 'next' AND status = 'approved' AND NOT EXISTS (
          SELECT 1 FROM sponsorship AS running
          WHERE running.gesture_id = mine.gesture_id AND running.slot = 'current'
            AND running.status <> 'ended')`,
      )
      .bind(now, now + year),
  ]);
}

/**
 * Once, 30 days before the end: one email for each payment. Not for a gesture with a
 * renewal that waits already.
 */
export async function sendReminders(db: D1Database) {
  if (!canPay()) return; // the link would not work
  const now = Date.now();
  const isDue = `status = 'approved' AND slot = 'current' AND reminded_at IS NULL
    AND ends_at > ?1 AND ends_at <= ?2
    AND EXISTS (SELECT 1 FROM gesture WHERE id = mine.gesture_id AND published = 1)
    AND NOT EXISTS (SELECT 1 FROM sponsorship AS waiting
      WHERE waiting.gesture_id = mine.gesture_id AND waiting.slot = 'next'
        AND waiting.status <> 'ended')`;
  const until = now + 30 * day;
  const { results } = await db
    .prepare(
      `SELECT DISTINCT payment_id AS id FROM sponsorship AS mine
      WHERE payment_id IS NOT NULL AND ${isDue}`,
    )
    .bind(now, until)
    .all<{ id: string }>();
  for (const { id } of results) {
    // Written down first, so two jobs at once cannot both send it.
    const claimed = await db
      .prepare(
        `UPDATE sponsorship AS mine SET reminded_at = ?1
        WHERE payment_id = ?3 AND ${isDue} RETURNING id`,
      )
      .bind(now, until, id)
      .all<{ id: string }>();
    const ids = claimed.results.map((row) => row.id);
    if (!ids.length || (await mailReminder(db, id, ids))) continue;
    // It did not go out, so try again tomorrow.
    await db
      .prepare(
        `UPDATE sponsorship SET reminded_at = NULL
        WHERE id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(JSON.stringify(ids))
      .run();
  }
}
