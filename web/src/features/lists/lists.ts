import { env } from "cloudflare:workers";
import { randomBytes } from "node:crypto";
import { and, desc, eq, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";
import type { z } from "zod";
import { gesture, list } from "../../db/schema";
import type { Locale } from "../../locales";
import { listGestures } from "../gestures/gestures";
import { Refused } from "../refused";
import { type ListChanges, maxGestures, maxLists, type NewList } from "./rules";

export type List = {
  id: string;
  ownerId: string;
  name: string;
  notes: string;
  gestures: string[]; // slugs of published gestures, in order
  shareToken: string | null;
  updatedAt: number;
};

/** Drizzle cannot put our own SQL in a D1 batch, so we hand it over ourselves. */
function prepare(db: D1Database, statement: SQL) {
  const { sql: text, params } = new SQLiteAsyncDialect().sqlToQuery(statement);
  return db.prepare(text).bind(...params);
}

/** A list this person made. Never the favorites, a lesson or someone else's list. */
export const isMine = (userId: string) =>
  sql`(list.owner_id = ${userId} AND list.is_favorites = 0 AND list.for_teachers = 0)`;

export const readLists = (db: D1Database, where: SQL | undefined) =>
  drizzle(db)
    .select({
      id: list.id,
      ownerId: list.ownerId,
      name: list.name,
      notes: list.notes,
      isFavorites: list.isFavorites,
      shareToken: list.shareToken,
      updatedAt: list.updatedAt,
      gestures: sql<string[]>`(
        SELECT json_group_array(slug) FROM (
          SELECT gesture.slug FROM list_item
          JOIN gesture ON gesture.id = list_item.gesture_id
          WHERE list_item.list_id = list.id AND gesture.published = 1
          ORDER BY list_item.position
        )
      )`.mapWith(JSON.parse),
    })
    .from(list)
    .where(where)
    .orderBy(desc(list.updatedAt), list.id);

/** Favorites with the newest first, and lists with the newest change first. */
export async function getLists(
  db: D1Database,
  userId: string,
): Promise<{ favorites: string[]; lists: List[] }> {
  const rows = await readLists(
    db,
    and(eq(list.ownerId, userId), eq(list.forTeachers, 0)),
  );
  return {
    favorites: rows.find((row) => row.isFavorites)?.gestures.toReversed() ?? [],
    lists: rows.filter((row) => !row.isFavorites),
  };
}

/** `access` says which lists this person may use, like `isMine`. */
export async function getList(
  db: D1Database,
  access: SQL,
  id: string,
): Promise<List> {
  const [found] = await readLists(db, and(access, eq(list.id, id)));
  if (!found) throw new Refused("not_found");
  return found;
}

/** The apps call another address than the site, so we use the address of the site. */
export const shareUrl = (token: string, requestUrl: string | URL) =>
  new URL(`/lists/${token}`, env.SITE_URL || requestUrl).href;

/** For anyone who has the link. */
export async function getSharedList(
  db: D1Database,
  token: string,
): Promise<Pick<List, "name" | "notes" | "gestures">> {
  const [found] = await readLists(
    db,
    and(eq(list.shareToken, token), eq(list.forTeachers, 0)),
  );
  if (!found) throw new Refused("not_found");
  const { name, notes, gestures } = found; // never who made it
  return { name, notes, gestures };
}

/** The names that go with these slugs, in the same order. */
export async function nameGestures(
  db: D1Database,
  slugs: string[],
  locale: Locale,
): Promise<{ slug: string; name: string }[]> {
  const { gestures } = await listGestures(db, locale);
  const names = new Map(gestures.map(({ slug, name }) => [slug, name]));
  return slugs.flatMap((slug) => {
    const name = names.get(slug);
    return name ? [{ slug, name }] : [];
  });
}

/**
 * Adds favorites, with the newest first in `slugs`. Skips what we do not know.
 * Keeps a hidden gesture too, so it is back when the gesture is.
 */
export async function addFavorites(
  db: D1Database,
  userId: string,
  slugs: string[],
) {
  const wanted = JSON.stringify(slugs);
  await db.batch([
    // Nobody sees the name.
    prepare(
      db,
      sql`
      INSERT INTO list (id, owner_id, name, is_favorites, updated_at)
      VALUES (${crypto.randomUUID()}, ${userId}, 'Favorites', 1, ${Date.now()})
      ON CONFLICT DO NOTHING`,
    ),
    prepare(
      db,
      sql`
      INSERT INTO list_item (list_id, gesture_id, position)
      SELECT list.id, gesture.id,
        (SELECT coalesce(max(position), 0) FROM list_item WHERE list_id = list.id)
          + json_array_length(${wanted}) - wanted.key
      FROM json_each(${wanted}) AS wanted
      JOIN gesture ON gesture.slug = wanted.value
      JOIN list ON list.owner_id = ${userId} AND list.is_favorites = 1
      WHERE true
      ON CONFLICT DO NOTHING`,
    ),
  ]);
}

export async function removeFavorite(
  db: D1Database,
  userId: string,
  slug: string,
) {
  await drizzle(db).run(sql`
    DELETE FROM list_item
    WHERE list_id = (SELECT id FROM list WHERE owner_id = ${userId} AND is_favorites = 1)
      AND gesture_id = (SELECT id FROM gesture WHERE slug = ${slug})`);
}

export async function createList(
  db: D1Database,
  userId: string,
  { name, notes = "" }: z.infer<typeof NewList>,
): Promise<List> {
  const id = crypto.randomUUID();
  // One statement counts and adds, so two requests cannot pass the limit.
  const { meta } = await drizzle(db).run(sql`
    INSERT INTO list (id, owner_id, name, notes, updated_at)
    SELECT ${id}, ${userId}, ${name}, ${notes}, ${Date.now()}
    WHERE (SELECT count(*) FROM list WHERE ${isMine(userId)}) < ${maxLists}`);
  if (!meta.changes) throw new Refused("too_many_lists");
  return getList(db, isMine(userId), id);
}

/** `gestures` is the new order. It must hold the gestures the person sees now. */
export async function updateList(
  db: D1Database,
  access: SQL,
  id: string,
  { name, notes, gestures }: z.infer<typeof ListChanges>,
): Promise<List> {
  const order = gestures ? JSON.stringify(gestures) : null;
  const shown = sql`
    FROM list_item JOIN gesture ON gesture.id = list_item.gesture_id
    WHERE list_item.list_id = ${id} AND gesture.published = 1`;
  const canChange = sql`EXISTS (SELECT 1 FROM list WHERE list.id = ${id} AND ${access})
    AND (${order} IS NULL OR (
      SELECT count(*) = json_array_length(${order})
        AND total(slug IN (SELECT value FROM json_each(${order}))) = json_array_length(${order})
      ${shown}))`;

  const [changed] = await db.batch([
    prepare(
      db,
      sql`
      UPDATE list SET name = coalesce(${name ?? null}, name),
        notes = coalesce(${notes ?? null}, notes), updated_at = ${Date.now()}
      WHERE id = ${id} AND ${canChange}`,
    ),
    // Gestures swap places with each other. A hidden gesture keeps its place.
    prepare(
      db,
      sql`
      WITH shown AS (
        SELECT list_item.gesture_id, slug, position,
          row_number() OVER (ORDER BY position) - 1 AS place
        ${shown}
      )
      UPDATE list_item SET position = target.position
      FROM shown
      JOIN json_each(${order}) AS wanted ON wanted.value = shown.slug
      JOIN shown AS target ON target.place = wanted.key
      WHERE list_item.list_id = ${id}
        AND list_item.gesture_id = shown.gesture_id AND ${canChange}`,
    ),
  ]);
  const updated = await getList(db, access, id);
  if (!changed?.meta.changes) throw new Refused("list_changed");
  return updated;
}

export async function deleteList(db: D1Database, access: SQL, id: string) {
  const { meta } = await drizzle(db)
    .delete(list)
    .where(and(eq(list.id, id), access));
  if (!meta.changes) throw new Refused("not_found");
}

/** Marks the list as changed, if the statement before this one changed something. */
const touch = (id: string) =>
  sql`UPDATE list SET updated_at = ${Date.now()} WHERE id = ${id} AND changes() > 0`;

/** Adds a gesture at the end. */
export async function addToList(
  db: D1Database,
  access: SQL,
  id: string,
  slug: string,
): Promise<List> {
  await db.batch([
    prepare(
      db,
      sql`
      INSERT INTO list_item (list_id, gesture_id, position)
      SELECT list.id, gesture.id,
        (SELECT coalesce(max(position), 0) + 1 FROM list_item WHERE list_id = list.id)
      FROM list JOIN gesture ON gesture.slug = ${slug} AND gesture.published = 1
      WHERE list.id = ${id} AND ${access}
        AND (SELECT count(*) FROM list_item WHERE list_id = list.id) < ${maxGestures}
      ON CONFLICT DO NOTHING`,
    ),
    prepare(db, touch(id)),
  ]);
  const updated = await getList(db, access, id);
  if (!updated.gestures.includes(slug)) {
    const known = await drizzle(db)
      .select({ id: gesture.id })
      .from(gesture)
      .where(and(eq(gesture.slug, slug), eq(gesture.published, 1)));
    throw new Refused(known.length ? "list_full" : "not_found");
  }
  return updated;
}

export async function removeFromList(
  db: D1Database,
  access: SQL,
  id: string,
  slug: string,
): Promise<List> {
  await db.batch([
    prepare(
      db,
      sql`
      DELETE FROM list_item
      WHERE list_id = (SELECT id FROM list WHERE list.id = ${id} AND ${access})
        AND gesture_id = (SELECT id FROM gesture WHERE slug = ${slug})`,
    ),
    prepare(db, touch(id)),
  ]);
  return getList(db, access, id);
}

/** Makes a view link, or keeps the one there is. */
export async function shareList(
  db: D1Database,
  userId: string,
  id: string,
): Promise<List> {
  const token = randomBytes(32).toString("base64url");
  await drizzle(db)
    .update(list)
    .set({ shareToken: sql`coalesce(share_token, ${token})` })
    .where(and(eq(list.id, id), isMine(userId)));
  return getList(db, isMine(userId), id);
}

/** The old link stops working at once. */
export async function stopSharing(
  db: D1Database,
  userId: string,
  id: string,
): Promise<List> {
  await drizzle(db)
    .update(list)
    .set({ shareToken: null })
    .where(and(eq(list.id, id), isMine(userId)));
  return getList(db, isMine(userId), id);
}
