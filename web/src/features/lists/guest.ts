import { env } from "cloudflare:workers";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import { gesture } from "../../db/schema";
import { checkLimits, networkOf } from "../limits";
import { Refused } from "../refused";
import { prepare } from "./lists";

// People without an account in the old app. What they saved is in KV, loaded by `move/`.
// The guest id is their only secret, so never log it.

/** The old app made `guest_` and something random. We take a bit more, and never too much. */
export const GuestId = z.string().regex(/^[\w-]{1,100}$/);

/** One line of `guests.jsonl`. Gestures are slugs, and favorites have the oldest first. */
type Guest = {
  favorites: string[];
  lists: { name: string; notes?: string; items: string[] }[];
};

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

async function readGuest(action: string, guestId: string, ip: string) {
  // A whole school can share one network.
  await checkLimits({ [`${action}:${networkOf(ip)}`]: 60 }, 10);
  const key = sha256(guestId);
  const found = await env.GUESTS.get<Guest>(key, "json");
  return { key, found };
}

/** What a guest saved, without gestures that are hidden now. Nothing for an unknown id. */
export async function getGuest(guestId: string, ip: string) {
  const { found } = await readGuest("guest", guestId, ip);
  // The app never asks again after an answer. So first be sure that the guests are here.
  if (!found && !(await env.GUESTS.get("loaded"))) {
    throw new Refused("not_ready");
  }
  const { favorites, lists } = found ?? { favorites: [], lists: [] };
  const rows = await drizzle(env.DB)
    .select({ slug: gesture.slug })
    .from(gesture)
    .where(eq(gesture.published, 1));
  const published = new Set(rows.map(({ slug }) => slug));
  const shown = (slugs: string[]) => slugs.filter((s) => published.has(s));
  return {
    favorites: shown(favorites).toReversed(),
    lists: lists.map(({ name, notes = "", items }) => ({
      name,
      notes,
      gestures: shown(items),
    })),
  };
}

/**
 * Copies the lists of a guest to an account, all at once. Is one of them there already?
 * Then this was done before, and nothing changes. The limit of 100 lists does not count,
 * and a hidden gesture comes along.
 */
export async function copyGuestLists(
  userId: string,
  guestId: string,
  ip: string,
) {
  const { key, found } = await readGuest("guest-lists", guestId, ip);
  if (!found) throw new Refused("not_found"); // the app keeps its lists then
  const lists = JSON.stringify(
    found.lists.map(({ name, notes = "", items }, index) => ({
      id: sha256(`${userId}:${key}:${index}`), // the same every time
      name,
      notes,
      items,
    })),
  );
  await env.DB.batch([
    prepare(
      env.DB,
      sql`
      INSERT INTO list (id, owner_id, name, notes, updated_at)
      SELECT value ->> 'id', ${userId}, value ->> 'name', value ->> 'notes', ${Date.now()} - key
      FROM json_each(${lists})
      WHERE NOT EXISTS (
        SELECT 1 FROM list WHERE list.id IN (SELECT value ->> 'id' FROM json_each(${lists}))
      )`,
    ),
    // Only if the statement before this one added the lists.
    prepare(
      env.DB,
      sql`
      INSERT INTO list_item (list_id, gesture_id, position)
      SELECT wanted.value ->> 'id', gesture.id, item.key + 1
      FROM json_each(${lists}) AS wanted
      JOIN json_each(wanted.value, '$.items') AS item
      JOIN gesture ON gesture.slug = item.value
      WHERE changes() > 0
      ON CONFLICT DO NOTHING`,
    ),
  ]);
}
