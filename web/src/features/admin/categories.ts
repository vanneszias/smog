import type { z } from "zod";
import { Refused } from "../refused";
import { logChange } from "./log";
import type { CategoryInput } from "./rules";
import { withFreeSlug } from "./slugs";

type Input = z.output<typeof CategoryInput>;

export type EditedCategory = {
  id: string;
  nl: string;
  en: string | null;
  fr: string | null;
};

export async function listCategories(
  db: D1Database,
): Promise<EditedCategory[]> {
  const { results } = await db
    .prepare(
      `SELECT id, name_nl AS nl, name_en AS en, name_fr AS fr
      FROM category ORDER BY position, name_nl, id`,
    )
    .all<EditedCategory>();
  return results;
}

/** The new one comes last. */
export const createCategory = (
  db: D1Database,
  adminId: string,
  { nl, en, fr }: Input,
) =>
  withFreeSlug("category", nl, (slug) => {
    const id = crypto.randomUUID();
    return db.batch([
      db
        .prepare(
          `INSERT INTO category (id, slug, name_nl, name_en, name_fr, position)
          SELECT ?1, ?2, ?3, ?4, ?5, coalesce(max(position), 0) + 1 FROM category`,
        )
        .bind(id, slug, nl, en || null, fr || null),
      logChange(db, adminId, "category.create", id),
    ]);
  });

export async function renameCategory(
  db: D1Database,
  adminId: string,
  id: string,
  { nl, en, fr }: Input,
) {
  const [renamed] = await db.batch([
    db
      .prepare(
        "UPDATE category SET name_nl = ?2, name_en = ?3, name_fr = ?4 WHERE id = ?1",
      )
      .bind(id, nl, en || null, fr || null),
    logChange(db, adminId, "category.update", id),
  ]);
  if (!renamed?.meta.changes) throw new Refused("not_found");
}

/** Swaps places with the one before or after it. Already first or last? Then nothing. */
export async function moveCategory(
  db: D1Database,
  adminId: string,
  id: string,
  step: -1 | 1,
) {
  await db.batch([
    // Old positions can have gaps and doubles, so this numbers them all again.
    db
      .prepare(
        `WITH placed AS (
          SELECT id, row_number() OVER (ORDER BY position, name_nl, id) AS place
          FROM category
        ), moved AS (
          SELECT place AS origin, place + ?2 AS target FROM placed WHERE id = ?1
        )
        UPDATE category SET position = CASE place
          WHEN origin THEN target WHEN target THEN origin ELSE place END
        FROM placed, moved
        WHERE category.id = placed.id
          AND target BETWEEN 1 AND (SELECT count(*) FROM placed)`,
      )
      .bind(id, step),
    logChange(db, adminId, "category.move", id),
  ]);
}

/** The gestures stay. */
export async function deleteCategory(
  db: D1Database,
  adminId: string,
  id: string,
) {
  const [deleted] = await db.batch([
    db.prepare("DELETE FROM category WHERE id = ?1").bind(id),
    logChange(db, adminId, "category.delete", id),
  ]);
  if (!deleted?.meta.changes) throw new Refused("not_found");
}
