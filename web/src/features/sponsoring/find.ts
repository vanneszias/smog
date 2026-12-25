import { asc, desc, eq, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { gesture, payment, sponsorship } from "../../db/schema";
import type { Locale } from "../../locales";

export type Payment = typeof payment.$inferSelect;
export type Found = {
  sponsorship: typeof sponsorship.$inferSelect;
  payment: Payment | null; // old imported ones can miss it
  gesture: { slug: string; published: number; name: string };
};

/**
 * Sponsorships with their payment and gesture. Never for visitors: this holds email
 * addresses. First what an admin must check, then refunds, then what is live.
 */
export const findSponsorships = (
  db: D1Database,
  locale: Locale,
  where?: SQL,
): Promise<Found[]> =>
  drizzle(db)
    .select({
      sponsorship,
      payment,
      gesture: {
        slug: gesture.slug,
        published: gesture.published,
        name: sql<string>`(SELECT name FROM gesture_text
          WHERE gesture_id = ${gesture.id} AND locale IN (${locale}, 'nl')
          ORDER BY locale = 'nl' LIMIT 1)`,
      },
    })
    .from(sponsorship)
    .innerJoin(gesture, eq(gesture.id, sponsorship.gestureId))
    .leftJoin(payment, eq(payment.id, sponsorship.paymentId))
    .where(where)
    .orderBy(
      sql`CASE WHEN ${sponsorship.status} = 'review' THEN 0
        WHEN ${payment.status} = 'refund_needed' THEN 1
        WHEN ${sponsorship.status} = 'approved' THEN 2 ELSE 3 END`,
      desc(payment.createdAt),
      asc(gesture.slug),
    )
    .limit(1000);

export const ofPayment = (db: D1Database, paymentId: string, locale: Locale) =>
  findSponsorships(db, locale, eq(sponsorship.paymentId, paymentId));

export async function getPayment(db: D1Database, id: string) {
  const [found] = await drizzle(db)
    .select()
    .from(payment)
    .where(eq(payment.id, id));
  return found;
}
