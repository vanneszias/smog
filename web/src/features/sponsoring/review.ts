import { logError } from "../../log";
import { logChange } from "../admin/log";
import { Refused } from "../refused";
import { mailLive, mailRefundNeeded, mailRejected } from "./emails";
import { getPayment } from "./find";
import { pickedLogo, saveLogo } from "./logo";
import {
  cancelMolliePayment,
  canPay,
  getMolliePayment,
  type MolliePayment,
} from "./mollie";
import { setOwed } from "./owed";
import { Reason, SponsorName, year } from "./rules";
import { settle, takePayment } from "./settle";

// Only for admins. The pages check that.
//
// An admin decides once for all gestures of a payment. An old imported sponsorship can
// miss its payment. Then `id` is its own id, and it goes one at a time.

export const isOfIt = "coalesce(mine.payment_id, mine.id) = ?1";
/** A renewal of it, paid or not, that waits for its year. */
export const renewsIt = `mine.slot = 'next' AND EXISTS (
  SELECT 1 FROM sponsorship AS running
  WHERE running.gesture_id = mine.gesture_id AND running.slot = 'current'
    AND running.status = 'approved' AND running.ends_at = mine.starts_at
    AND coalesce(running.payment_id, running.id) = ?1)`;
export const inReview = `${isOfIt} AND mine.status = 'review'`;
export const stops = `(mine.status = 'approved' AND ${isOfIt}
  OR mine.status IN ('unpaid', 'approved') AND ${renewsIt})`;

/** The price of some of its gestures must go back. `which` picks them from `mine`. */
export const owePrice = (db: D1Database, id: string, which: string) => {
  const price = `amount_cents
    * (SELECT count(*) FROM sponsorship AS mine WHERE payment_id = payment.id AND ${which})
    / (SELECT count(*) FROM sponsorship WHERE payment_id = payment.id)`;
  return db
    .prepare(
      `UPDATE payment SET ${setOwed({ owed: `owed_cents + ${price}` })}
      WHERE id IN (SELECT payment_id FROM sponsorship AS mine WHERE ${which})
      RETURNING id, min(${price}, refund_cents) AS cents`,
    )
    .bind(id);
};

/** All start now, so not when nobody can see one of the gestures. */
export async function approve(db: D1Database, adminId: string, id: string) {
  const now = Date.now();
  const [changed] = await db.batch([
    db
      .prepare(
        `UPDATE sponsorship AS mine SET status = 'approved', starts_at = ?2, ends_at = ?3
        WHERE ${inReview} AND NOT EXISTS (
          SELECT 1 FROM sponsorship AS mine JOIN gesture ON gesture.id = mine.gesture_id
          WHERE ${inReview} AND gesture.published = 0)`,
      )
      .bind(id, now, now + year),
    logChange(db, adminId, "sponsorship.approve", id),
  ]);
  if (changed?.meta.changes) return mailLive(db, id);
  const waits = await db
    .prepare(`SELECT 1 FROM sponsorship AS mine WHERE ${inReview}`)
    .bind(id)
    .first();
  throw new Refused(waits ? "not_published" : "changed");
}

/** The gestures are free again, and their price must go back. */
export async function reject(
  db: D1Database,
  adminId: string,
  id: string,
  typedReason: string,
) {
  const { data: reason } = Reason.safeParse(typedReason);
  if (!reason) throw new Refused("bad_form");
  const [refund, changed] = await db.batch<{ id: string; cents: number }>([
    owePrice(db, id, inReview),
    db
      .prepare(
        `UPDATE sponsorship AS mine SET status = 'ended', end_reason = 'rejected'
        WHERE ${inReview}`,
      )
      .bind(id),
    logChange(db, adminId, "sponsorship.reject", id),
  ]);
  if (!changed?.meta.changes) throw new Refused("changed");
  const cents = refund?.results[0]?.cents;
  await mailRejected(db, id, reason, cents);
  if (cents) await mailRefundNeeded(db, id);
}

/**
 * Stops what is live, and a renewal that waits. The running year is not paid back, a
 * year that did not start is. An unpaid renewal can still be paid: `takePayment` never
 * brings a cancelled one back, so that money goes back too.
 */
export async function stop(db: D1Database, adminId: string, id: string) {
  const [refunds, changed] = await db.batch<{ id: string; cents: number }>([
    owePrice(
      db,
      id,
      `mine.slot = 'next' AND mine.status = 'approved' AND ${stops}`,
    ),
    db
      .prepare(
        `UPDATE sponsorship AS mine SET status = 'ended', end_reason = 'cancelled'
        WHERE ${stops}`,
      )
      .bind(id),
    logChange(db, adminId, "sponsorship.stop", id),
  ]);
  if (!changed?.meta.changes) throw new Refused("changed");
  for (const refund of refunds?.results ?? []) {
    if (refund.cents) await mailRefundNeeded(db, refund.id);
  }
}

export function readFixForm(form: FormData) {
  const { data: name } = SponsorName.safeParse(form.get("name"));
  if (!name) throw new Refused("bad_form");
  return { name, file: pickedLogo(form), dropLogo: form.has("dropLogo") };
}

/** Without a new file the logo stays, unless it must go. The price does not change. */
export async function fixSponsorship(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  adminId: string,
  id: string,
  { name, file, dropLogo }: { name: string; file?: File; dropLogo: boolean },
) {
  const logo = file && (await saveLogo(FILES, file));
  const [changed] = await DB.batch([
    DB.prepare(
      `UPDATE sponsorship AS mine SET display_name = ?2,
        logo = coalesce(?3, CASE WHEN ?4 THEN NULL ELSE logo END)
      WHERE status <> 'ended' AND (${isOfIt} OR ${renewsIt})`,
    ).bind(id, name, logo ?? null, Number(dropLogo)),
    logChange(DB, adminId, "sponsorship.update", id),
  ]);
  if (!changed?.meta.changes) throw new Refused("changed");
}

/**
 * For money that came another way. Asks Mollie first: did they pay there after all?
 * Then that counts, and it is not paid twice.
 */
export async function markPaid(db: D1Database, adminId: string, id: string) {
  const payment = await getPayment(db, id);
  let mollie: MolliePayment | undefined;
  if (payment?.mollieId && canPay()) {
    try {
      mollie = await getMolliePayment(payment.mollieId);
    } catch (error) {
      logError("[sponsoring] Failed to ask Mollie:", error);
      throw new Refused("payment_failed");
    }
  }
  if (mollie?.status === "paid") return settle(db, mollie);
  if (!(await takePayment(db, id, { adminId }))) throw new Refused("changed");
  if (!mollie?.isCancelable) return;
  // So nobody pays it a second time. When they still do, `settle` sees that.
  await cancelMolliePayment(mollie.id).catch((error) =>
    logError("[sponsoring] Failed to cancel a payment:", error),
  );
}

/**
 * For money that went back another way. `seenCents` is what the admin saw. First we ask
 * Mollie, because it can tell us late about a refund there. Only what is left after that
 * went back by hand. Is there more to give back than they saw? Then they look again.
 */
export async function markRefunded(
  db: D1Database,
  adminId: string,
  id: string,
  seenCents: number,
) {
  const seen = await getPayment(db, id);
  if (!seenCents || seen?.refundCents !== seenCents) {
    throw new Refused("changed");
  }
  if (seen.mollieId) {
    try {
      const mollie = await getMolliePayment(seen.mollieId);
      if (mollie) await settle(db, mollie);
    } catch (error) {
      logError("[sponsoring] Failed to ask Mollie:", error);
      throw new Refused("ask_mollie_later");
    }
    const now = await getPayment(db, id);
    if (now?.refundCents === 0) return; // it was all in Mollie
  }
  const [changed] = await db.batch([
    db
      .prepare(
        `UPDATE payment SET status = 'refunded',
          refunded_cents = refunded_cents + refund_cents,
          refunded_by_hand_cents = refunded_by_hand_cents + refund_cents
        WHERE id = ?1 AND status = 'refund_needed' AND refund_cents <= ?2
          AND owed_cents = ?3`,
      )
      .bind(id, seenCents, seen.owedCents),
    logChange(db, adminId, "payment.refunded", id),
  ]);
  if (!changed?.meta.changes) throw new Refused("changed");
}
