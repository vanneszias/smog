import type { Existing, Plan, Rows } from "./plan";
import { tables } from "./plan";
import { insert, type Row } from "./sql";

// Everything that talks to the new database, in SQL.

type Table = (typeof tables)[number];

/**
 * A row that is there already stays. Only a gesture gets the video and the Dutch text of
 * the backup, and a masked person can become real. Without a change nothing is written.
 */
const onConflict: Record<Table, string> = {
  user: `(id) DO UPDATE SET email = excluded.email, name = excluded.name
    WHERE user.email LIKE '%@example.invalid' AND excluded.email <> user.email`,
  category: "(id) DO NOTHING",
  gesture: `(id) DO UPDATE SET video = excluded.video, published = excluded.published,
    updated_at = excluded.updated_at
    WHERE gesture.video IS NOT excluded.video OR gesture.published <> excluded.published`,
  gesture_text: `(gesture_id, locale) DO UPDATE SET name = excluded.name,
    sort_name = excluded.sort_name, description = excluded.description,
    keywords = excluded.keywords
    WHERE (gesture_text.name, gesture_text.sort_name, gesture_text.description, gesture_text.keywords)
      <> (excluded.name, excluded.sort_name, excluded.description, excluded.keywords)`,
  gesture_category: "(gesture_id, category_id) DO NOTHING",
  list: "(id) DO NOTHING",
  list_item: "(list_id, gesture_id) DO NOTHING",
  payment: "(id) DO NOTHING",
  sponsorship: "(id) DO NOTHING",
};

export const toSql = (rows: Rows) =>
  tables.map((table) => insert(table, rows[table], onConflict[table])).join("");

/** What `makePlan` must know. */
const existingSql: Record<keyof Existing, string> = {
  users: "SELECT id, email FROM user",
  // Asks for the video too, so it stops when the last migration is not there.
  gestures: "SELECT id, slug, legacy_id AS legacyId, video FROM gesture",
  categories: "SELECT id, slug FROM category",
  favorites: "SELECT id, owner_id AS ownerId FROM list WHERE is_favorites = 1",
  payments: "SELECT id, mollie_id AS mollieId FROM payment",
  sponsorships:
    "SELECT id, gesture_id AS gestureId FROM sponsorship WHERE slot = 'current' AND status <> 'ended'",
};

export type Query = (sql: string[]) => Row[][];

export function readExisting(query: Query): Existing {
  const names = Object.keys(existingSql);
  const results = query(Object.values(existingSql));
  return Object.fromEntries(
    names.map((name, index) => [name, results[index] ?? []]),
  ) as unknown as Existing;
}

const keys: Record<Table, string[]> = {
  user: ["id"],
  category: ["id"],
  gesture: ["id", "legacy_id", "slug", "video", "published"],
  gesture_text: ["gesture_id", "locale", "name", "keywords"],
  gesture_category: ["gesture_id", "category_id"],
  list: ["id", "owner_id", "is_favorites"],
  list_item: ["list_id", "gesture_id"],
  payment: ["id", "mollie_id", "amount_cents"],
  sponsorship: ["id", "payment_id", "gesture_id"],
};

/** Looks up every row of the plan in the database. */
export function compare(query: Query, rows: Rows) {
  const results = query([
    ...tables.map((table) => `SELECT ${keys[table].join(", ")} FROM ${table}`),
    "PRAGMA foreign_key_check",
  ]);
  const counts = tables.map((table, index) => {
    const keyOf = (row: Row) =>
      JSON.stringify(keys[table].map((column) => row[column]));
    const found = new Set(results[index]?.map(keyOf));
    const missing = rows[table].filter((row) => !found.has(keyOf(row))).length;
    return {
      table,
      expected: rows[table].length,
      missing,
      inDatabase: found.size,
    };
  });
  return { counts, brokenLinks: results[tables.length]?.length ?? 0 };
}

/** The files next to the SQL. */
export const otherFiles = ({ guests, playbackIds, logos }: Plan) => ({
  "guests.jsonl": guests.map((guest) => JSON.stringify(guest)),
  "playback-ids.txt": playbackIds,
  "logos.txt": logos,
});
