import { env } from "cloudflare:workers";
import type { z } from "zod";
import { type Locale, locales } from "../../locales";
import { logError } from "../../log";
import { Refused } from "../refused";
import { logChange } from "./log";
import { readVideo } from "./mux";
import type { GestureInput } from "./rules";
import { normalizeText, withFreeSlug } from "./slugs";

type Input = z.output<typeof GestureInput>;

/** Every gesture, also the ones that are not published, by Dutch name. */
export async function listAllGestures(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT gesture.id, name, published FROM gesture
      JOIN gesture_text ON gesture_id = gesture.id AND locale = 'nl'
      ORDER BY sort_name, gesture.id`,
    )
    .all<{ id: string; name: string; published: number }>();
  return results;
}

export type EditedGesture = {
  id: string;
  published: number;
  playbackId: string | null;
  updatedAt: number;
  texts: Partial<
    Record<Locale, { name: string; description: string; keywords: string }>
  >;
  categories: string[]; // ids
};

export async function getEditedGesture(
  db: D1Database,
  id: string,
): Promise<EditedGesture> {
  const row = await db
    .prepare(
      `SELECT id, published, video_playback_id AS playbackId, updated_at AS updatedAt,
        (SELECT json_group_object(locale, json_object(
          'name', name, 'description', description, 'keywords', keywords))
          FROM gesture_text WHERE gesture_id = gesture.id) AS texts,
        (SELECT json_group_array(category_id)
          FROM gesture_category WHERE gesture_id = gesture.id) AS categories
      FROM gesture WHERE id = ?1`,
    )
    .bind(id)
    .first<
      Omit<EditedGesture, "texts" | "categories"> & {
        texts: string;
        categories: string;
      }
    >();
  if (!row) throw new Refused("not_found");
  return {
    ...row,
    texts: JSON.parse(row.texts),
    categories: JSON.parse(row.categories),
  };
}

/** Only does something when the log row is there: then this save was not refused. */
function saveDetails(
  db: D1Database,
  id: string,
  logId: string,
  { texts, categories }: Input,
) {
  for (const { name, description, keywords } of Object.values(texts)) {
    if (!name && (description || keywords)) throw new Refused("no_name");
  }
  const isSaved = "EXISTS (SELECT 1 FROM log WHERE id = ?2)";
  const rows = locales
    .map((locale) => ({
      locale,
      ...texts[locale],
      sortName: normalizeText(texts[locale].name),
    }))
    .filter(({ name }) => name);
  return [
    db
      .prepare(`DELETE FROM gesture_text WHERE gesture_id = ?1 AND ${isSaved}`)
      .bind(id, logId),
    db
      .prepare(
        `INSERT INTO gesture_text (gesture_id, locale, name, sort_name, description, keywords)
        SELECT ?1, value ->> 'locale', value ->> 'name', value ->> 'sortName',
          value ->> 'description', value ->> 'keywords'
        FROM json_each(?3) WHERE ${isSaved}`,
      )
      .bind(id, logId, JSON.stringify(rows)),
    db
      .prepare(
        `DELETE FROM gesture_category WHERE gesture_id = ?1 AND ${isSaved}`,
      )
      .bind(id, logId),
    // Skips a category that someone just deleted.
    db
      .prepare(
        `INSERT INTO gesture_category (gesture_id, category_id)
        SELECT ?1, id FROM category
        WHERE id IN (SELECT value FROM json_each(?3)) AND ${isSaved}`,
      )
      .bind(id, logId, JSON.stringify(categories)),
  ];
}

async function newVideo({ uploadId }: Input) {
  if (!uploadId) return;
  const video = await readVideo(uploadId);
  if (!video) throw new Refused("video_failed");
  return video;
}

export async function createGesture(
  db: D1Database,
  adminId: string,
  input: Input,
): Promise<string> {
  const video = await newVideo(input);
  if (input.published && !video) throw new Refused("no_video");
  const id = crypto.randomUUID();
  const logId = crypto.randomUUID();
  await withFreeSlug("gesture", input.texts.nl.name, (slug) =>
    db.batch([
      db
        .prepare(
          `INSERT INTO gesture
            (id, slug, video_asset_id, video_playback_id, published, updated_at)
          VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
        )
        .bind(
          id,
          slug,
          video?.assetId ?? null,
          video?.playbackId ?? null,
          Number(input.published),
          Date.now(),
        ),
      logChange(db, adminId, "gesture.create", id, logId),
      ...saveDetails(db, id, logId, input),
    ]),
  );
  return id;
}

/** `updatedAt` is what the admin saw. Gives the new one. */
export async function updateGesture(
  db: D1Database,
  adminId: string,
  id: string,
  updatedAt: number,
  input: Input,
): Promise<number> {
  const video = await newVideo(input);
  const logId = crypto.randomUUID();
  const [updated] = await db.batch<{ updatedAt: number }>([
    db
      .prepare(
        `UPDATE gesture SET published = ?3,
          video_asset_id = CASE WHEN ?5 IS NULL THEN video_asset_id ELSE ?4 END,
          video_playback_id = coalesce(?5, video_playback_id),
          updated_at = max(?6, updated_at + 1)
        WHERE id = ?1 AND updated_at = ?2
          AND (?3 = 0 OR coalesce(?5, video_playback_id) IS NOT NULL)
        RETURNING updated_at AS updatedAt`,
      )
      .bind(
        id,
        updatedAt,
        Number(input.published),
        video?.assetId ?? null,
        video?.playbackId ?? null,
        Date.now(),
      ),
    logChange(db, adminId, "gesture.update", id, logId),
    ...saveDetails(db, id, logId, input),
  ]);
  const saved = updated?.results[0];
  if (saved) return saved.updatedAt;
  const current = await getEditedGesture(db, id);
  throw new Refused(current.updatedAt === updatedAt ? "no_video" : "changed");
}

/** Favorites, lists and notes lose it too. The video stays at Mux. */
export async function deleteGesture(
  db: D1Database,
  adminId: string,
  id: string,
) {
  const [notes, deleted] = await db.batch<Record<string, string | null>>([
    db
      .prepare(
        "SELECT drawing_1, drawing_2 FROM teacher_note WHERE gesture_id = ?1",
      )
      .bind(id),
    // Its sponsor paid for it, so that must stay in the books.
    db
      .prepare(
        `DELETE FROM gesture WHERE id = ?1
          AND NOT EXISTS (SELECT 1 FROM sponsorship WHERE gesture_id = ?1)
        RETURNING id`,
      )
      .bind(id),
    logChange(db, adminId, "gesture.delete", id),
  ]);
  if (!deleted?.results.length) {
    await getEditedGesture(db, id); // refuses when it is gone
    throw new Refused("was_sponsored");
  }

  const drawings = Object.values(notes?.results[0] ?? {}).filter(
    (key) => key !== null,
  );
  if (!drawings.length) return;
  // The gesture is gone already, so a file that stays behind is no reason to fail.
  await env.FILES.delete(drawings).catch((error) =>
    logError("[admin] Failed to delete drawings:", error),
  );
}
