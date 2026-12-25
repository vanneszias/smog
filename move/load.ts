import type { Existing, Plan, Rows } from "./plan";
import { once, tables } from "./plan";
import { insert, type Row, remove } from "./sql";

// Everything that talks to the new database, in SQL.

/** A gesture can be there already. The plan has looked at what must stay. */
const changeVideo = `ON CONFLICT (id) DO UPDATE SET video = excluded.video,
  published = excluded.published, updated_at = excluded.updated_at`;

/** Everything in one file, so all of it happens or nothing. */
export const toSql = (plan: Pick<Plan, "remove" | "rows">) =>
  [
    ...once.map((table) => remove(table, plan.remove[table])),
    ...tables.map((table) =>
      insert(table, plan.rows[table], table === "gesture" ? changeVideo : ""),
    ),
  ].join("");

/** What `makePlan` must know. */
const existingSql: Record<keyof Existing, string> = {
  user: "SELECT id, email FROM user",
  gesture: `SELECT id, slug, legacy_id AS legacyId, video, published, updated_at AS updatedAt,
    EXISTS (SELECT 1 FROM gesture_text WHERE gesture_id = gesture.id AND locale = 'nl') AS hasText
    FROM gesture`,
  category: "SELECT id, slug FROM category",
  list: "SELECT id, owner_id AS ownerId, is_favorites AS isFavorites FROM list",
  favorite: `SELECT list_id AS listId, gesture_id AS gestureId, position
    FROM list_item JOIN list ON list.id = list_id WHERE is_favorites = 1`,
  payment: "SELECT id, mollie_id AS mollieId FROM payment",
  sponsorship: `SELECT id, gesture_id AS gestureId,
    slot = 'current' AND status <> 'ended' AS isRunning FROM sponsorship`,
};

export type Query = (sql: string[]) => Row[][];

export function readExisting(query: Query): Existing {
  const names = Object.keys(existingSql);
  const results = query(Object.values(existingSql));
  return Object.fromEntries(
    names.map((name, index) => [name, results[index] ?? []]),
  ) as unknown as Existing;
}

/** Looks up every row we wrote in the database, with all its columns. */
export function compare(query: Query, rows: Rows) {
  const columns = tables.map((table) => Object.keys(rows[table][0] ?? {}));
  const results = query([
    ...tables.map((table, index) =>
      rows[table].length
        ? `SELECT ${columns[index]?.join(", ")} FROM ${table}`
        : `SELECT 1 FROM ${table}`,
    ),
    "PRAGMA foreign_key_check",
  ]);
  const counts = tables.map((table, index) => {
    const textOf = (row: Row) =>
      JSON.stringify(columns[index]?.map((column) => row[column]));
    const found = new Set(results[index]?.map(textOf));
    return {
      table,
      written: rows[table].length,
      wrong: rows[table].filter((row) => !found.has(textOf(row))).length,
      inDatabase: results[index]?.length ?? 0,
    };
  });
  return { counts, brokenLinks: results[tables.length]?.length ?? 0 };
}

/** The files next to the SQL. */
export const otherFiles = ({
  guests,
  playbackIds,
  logos,
  checkPayments,
}: Plan) => ({
  "guests.jsonl": guests.map((guest) => JSON.stringify(guest)),
  "playback-ids.txt": playbackIds,
  "logos.txt": logos,
  "check-payments.txt": checkPayments, // the real ids, also with a mask
});
