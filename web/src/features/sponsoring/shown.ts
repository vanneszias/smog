import { and, eq, gt, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sponsorship } from "../../db/schema";

export type Sponsor = { name: string; logoUrl?: string };

/**
 * What everyone may see: checked by an admin, and in its own year. A paid renewal is
 * dated right after the year before it, so it shows before the job of 00:00 starts it.
 */
export const isShown = (now = Date.now()) =>
  and(
    eq(sponsorship.status, "approved"),
    lte(sponsorship.startsAt, now),
    gt(sponsorship.endsAt, now),
  );

/** The sponsors that are live now, by the id of their gesture. */
export async function getSponsors(
  db: D1Database,
): Promise<Map<string, Sponsor>> {
  const rows = await drizzle(db)
    .select({
      gestureId: sponsorship.gestureId,
      name: sponsorship.displayName,
      logo: sponsorship.logo,
    })
    .from(sponsorship)
    .where(isShown());
  return new Map(
    rows.map(({ gestureId, name, logo }) => [
      gestureId,
      { name, ...(logo && { logoUrl: `/${logo}` }) },
    ]),
  );
}
