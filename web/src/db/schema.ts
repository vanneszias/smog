import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

// Drizzle cannot write STRICT. Add it by hand to every new table in a migration.

export const locales = ["nl", "en", "fr"] as const;
export type Locale = (typeof locales)[number];

export const gesture = sqliteTable(
  "gesture",
  {
    id: text().primaryKey(),
    slug: text().notNull().unique(), // never changes
    legacyId: text("legacy_id").unique(), // old links and printed QR codes
    videoAssetId: text("video_asset_id"), // Mux: to manage the video
    videoPlaybackId: text("video_playback_id"), // Mux: to play the video
    published: integer().notNull().default(0),
    updatedAt: integer("updated_at").notNull(), // epoch ms
  },
  () => [
    check("gesture_published", sql`published IN (0,1)`),
    check(
      "gesture_published_has_video",
      sql`published = 0 OR video_playback_id IS NOT NULL`,
    ),
  ],
);

export const gestureText = sqliteTable(
  "gesture_text",
  {
    gestureId: text("gesture_id")
      .notNull()
      .references(() => gesture.id, { onDelete: "cascade" }),
    locale: text({ enum: locales }).notNull(),
    name: text().notNull(),
    sortName: text("sort_name").notNull(),
    description: text().notNull().default(""),
    keywords: text().notNull().default(""), // separated by commas
  },
  (t) => [
    primaryKey({ columns: [t.gestureId, t.locale] }),
    index("gesture_text_browse").on(t.locale, t.sortName, t.gestureId),
    check("gesture_text_locale", sql`locale IN ('nl','en','fr')`),
    check("gesture_text_name", sql`length(name) BETWEEN 1 AND 120`),
  ],
);
