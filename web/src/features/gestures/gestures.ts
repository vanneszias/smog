import { and, asc, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { gesture, gestureText, type Locale } from "../../db/schema";

export type Gesture = {
  slug: string;
  name: string;
  description?: string;
  keywords: string[];
  playbackId: string;
};

/** One published gesture. No translation? Then the Dutch text. */
export async function getGesture(
  db: D1Database,
  slug: string,
  locale: Locale,
): Promise<Gesture | undefined> {
  const rows = await drizzle(db)
    .select()
    .from(gesture)
    .innerJoin(gestureText, eq(gestureText.gestureId, gesture.id))
    .where(
      and(
        eq(gesture.slug, slug),
        eq(gesture.published, 1),
        inArray(gestureText.locale, [locale, "nl"]),
      ),
    );
  const row = rows.find((r) => r.gesture_text.locale === locale) ?? rows.at(0);
  if (!row?.gesture.videoPlaybackId) return undefined;

  const { name, description, keywords } = row.gesture_text;
  return {
    slug: row.gesture.slug,
    name,
    ...(description && { description }),
    keywords: keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean),
    playbackId: row.gesture.videoPlaybackId,
  };
}

/** Every published gesture in Dutch, from A to Z. */
export function listGestures(
  db: D1Database,
): Promise<{ slug: string; name: string }[]> {
  return drizzle(db)
    .select({ slug: gesture.slug, name: gestureText.name })
    .from(gestureText)
    .innerJoin(gesture, eq(gesture.id, gestureText.gestureId))
    .where(and(eq(gestureText.locale, "nl"), eq(gesture.published, 1)))
    .orderBy(asc(gestureText.sortName), asc(gesture.id));
}
