import { env } from "cloudflare:workers";
import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { verification } from "../db/schema";
import { Refused, type RefusedCode } from "./refused";

/** A plain hash of something short is easy to guess. This one needs our secret. */
export const scramble = (text: string) =>
  createHmac("sha256", env.AUTH_SECRET).update(text).digest("hex");

/** With IPv6 one home has many addresses. The first four parts are the same. */
export const networkOf = (ip: string) =>
  `network ${ip.split("::")[0]?.split(":").slice(0, 4).join(":")}`;

/**
 * Counts tries in the table of the sign-in codes. Old rows there are cleared every
 * night. The name of a row is scrambled, so we keep no IP address.
 */
export async function checkLimits(
  limits: Record<string, number>, // the most tries for each name
  minutes: number,
  code: RefusedCode = "too_many",
) {
  const now = Date.now();
  const end = now + minutes * 60_000;
  const { expiresAt, value } = verification;
  const db = drizzle(env.DB);
  const counts = await Promise.all(
    Object.entries(limits).map(async ([name, max]) => {
      const id = scramble(name);
      const [row] = await db
        .insert(verification)
        .values({
          id,
          identifier: id,
          value: "1",
          expiresAt: new Date(end),
          createdAt: new Date(now),
          updatedAt: new Date(now),
        })
        .onConflictDoUpdate({
          target: verification.id,
          set: {
            value: sql`CASE WHEN ${expiresAt} < ${now} THEN 1 ELSE ${value} + 1 END`,
            expiresAt: sql`CASE WHEN ${expiresAt} < ${now} THEN ${end} ELSE ${expiresAt} END`,
          },
        })
        .returning({ value });
      return Number(row?.value) > max;
    }),
  );
  if (counts.includes(true)) throw new Refused(code);
}
