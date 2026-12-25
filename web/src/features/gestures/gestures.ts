import { and, asc, eq, inArray, or, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import {
  category,
  gesture,
  gestureCategory,
  gestureText,
} from "../../db/schema";
import type { Locale } from "../../locales";
import { getSponsors, type Sponsor } from "../sponsoring/shown";
import { rankGestures } from "./ranking";

export type Gesture = {
  slug: string;
  name: string;
  description?: string;
  keywords: string[];
  categories: string[]; // slugs
  playbackId: string;
  sponsor?: Sponsor;
};

export type Category = { slug: string; name: string };

/** Published gestures from A to Z, and their categories. No translation? Then the Dutch text. */
export async function listGestures(
  db: D1Database,
  locale: Locale,
  only?: SQL,
): Promise<{ gestures: Gesture[]; categories: Category[] }> {
  const isShown = and(eq(gesture.published, 1), only);
  const translatedName = {
    nl: category.nameNl,
    en: category.nameEn,
    fr: category.nameFr,
  }[locale];
  const categoryName = sql<string>`coalesce(${translatedName}, ${category.nameNl})`;

  const [rows, links, sponsors] = await Promise.all([
    drizzle(db)
      .select()
      .from(gesture)
      .innerJoin(gestureText, eq(gestureText.gestureId, gesture.id))
      .where(and(isShown, inArray(gestureText.locale, [locale, "nl"])))
      .orderBy(asc(gesture.id)),
    drizzle(db)
      .select({
        gestureId: gesture.id,
        slug: category.slug,
        name: categoryName,
      })
      .from(gestureCategory)
      .innerJoin(category, eq(category.id, gestureCategory.categoryId))
      .innerJoin(gesture, eq(gesture.id, gestureCategory.gestureId))
      .where(isShown)
      .orderBy(asc(category.position), asc(categoryName)),
    getSponsors(db),
  ]);

  const best = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    if (row.gesture_text.locale === locale || !best.has(row.gesture.id)) {
      best.set(row.gesture.id, row);
    }
  }
  const linksOf = Map.groupBy(links, (link) => link.gestureId);
  const categories = new Map(links.map(({ slug, name }) => [slug, name]));

  return {
    gestures: [...best.values()]
      .sort((a, b) =>
        a.gesture_text.sortName.localeCompare(b.gesture_text.sortName, locale),
      )
      .map(
        ({ gesture: { id, slug, videoPlaybackId }, gesture_text: text }) => ({
          slug,
          name: text.name,
          ...(text.description && { description: text.description }),
          keywords: text.keywords
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean),
          categories: (linksOf.get(id) ?? []).map((link) => link.slug),
          playbackId: videoPlaybackId as string, // the table checks this
          ...(sponsors.has(id) && { sponsor: sponsors.get(id) }),
        }),
      ),
    categories: [...categories].map(([slug, name]) => ({ slug, name })),
  };
}

/** One published gesture with its categories, by its slug or by its id from the old app. */
export async function getGesture(
  db: D1Database,
  slugOrOldId: string,
  locale: Locale,
): Promise<{ gesture: Gesture; categories: Category[] } | undefined> {
  const { gestures, categories } = await listGestures(
    db,
    locale,
    or(eq(gesture.slug, slugOrOldId), eq(gesture.legacyId, slugOrOldId)),
  );
  return gestures[0] && { gesture: gestures[0], categories };
}

/** At most 50 published gestures, best first. */
export async function searchGestures(
  db: D1Database,
  query: string,
  locale: Locale,
): Promise<Gesture[]> {
  const { gestures, categories } = await listGestures(db, locale);
  return rankGestures(gestures, categories, query, locale);
}
