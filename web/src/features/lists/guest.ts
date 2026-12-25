import { env } from "cloudflare:workers";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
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

/**
 * What a guest saved. Nothing for an unknown id. Also gestures that are hidden now:
 * the app asks only once, and shows them when they are back.
 */
export async function getGuest(guestId: string, ip: string) {
  // First this one. The other way around, the guests can arrive in between.
  const isLoaded = await env.GUESTS.get("loaded");
  const { found } = await readGuest("guest", guestId, ip);
  // The app never asks again after an answer, so be sure that the guests are here.
  if (!found && !isLoaded) throw new Refused("not_ready");
  const { favorites, lists } = found ?? { favorites: [], lists: [] };
  return {
    favorites: favorites.toReversed(),
    lists: lists.map(({ name, notes = "", items }) => ({
      name,
      notes,
      gestures: items,
    })),
  };
}

/**
 * Copies the lists of a guest to the first account that asks, once. After that nothing
 * changes, for nobody. The limit of 100 lists does not count.
 */
export async function copyGuestLists(
  userId: string,
  guestId: string,
  ip: string,
) {
  const { key, found } = await readGuest("guest-lists", guestId, ip);
  if (!found) throw new Refused("not_found"); // the app keeps its lists then
  const lists = JSON.stringify(
    found.lists.map(({ name, notes = "", items }) => ({
      id: crypto.randomUUID(),
      name,
      notes,
      items,
    })),
  );
  // Each statement only does something if the one before it did.
  await env.DB.batch([
    prepare(
      env.DB,
      sql`
      INSERT INTO guest (id, user_id) VALUES (${key}, ${userId})
      ON CONFLICT DO NOTHING`,
    ),
    prepare(
      env.DB,
      sql`
      INSERT INTO list (id, owner_id, name, notes, updated_at)
      SELECT value ->> 'id', ${userId}, value ->> 'name', value ->> 'notes', ${Date.now()} - key
      FROM json_each(${lists})
      WHERE changes() > 0`,
    ),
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
