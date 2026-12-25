import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { locales } from "../locales";

// Drizzle cannot write STRICT or WITHOUT ROWID. Add them by hand in the migration,
// as in docs/schema.sql.

export const roles = ["user", "teacher", "admin"] as const;

// Better Auth reads and writes the first four tables. It wants dates.
const date = (name: string) => integer(name, { mode: "timestamp_ms" });

export const user = sqliteTable(
  "user",
  {
    id: text().primaryKey(),
    name: text().notNull(), // empty until they fill it in
    email: text().notNull().unique(),
    emailVerified: integer("email_verified", { mode: "boolean" })
      .notNull()
      .default(false),
    image: text(),
    role: text({ enum: roles }).notNull().default("user"), // an admin can do all a teacher can
    locale: text({ enum: locales }).notNull().default("nl"),
    createdAt: date("created_at").notNull(),
    updatedAt: date("updated_at").notNull(),
  },
  () => [
    check("user_role", sql`role IN ('user','teacher','admin')`),
    check("user_locale", sql`locale IN ('nl','en','fr')`),
  ],
);

export const session = sqliteTable(
  "session",
  {
    id: text().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text().notNull().unique(),
    ipAddress: text("ip_address"), // Better Auth needs these two. We leave them empty.
    userAgent: text("user_agent"),
    expiresAt: date("expires_at").notNull(),
    createdAt: date("created_at").notNull(),
    updatedAt: date("updated_at").notNull(),
  },
  (t) => [index("session_user").on(t.userId)],
);

// Google and Apple. An emailed code needs no row here.
export const account = sqliteTable(
  "account",
  {
    id: text().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: date("access_token_expires_at"),
    refreshTokenExpiresAt: date("refresh_token_expires_at"),
    scope: text(),
    password: text(), // Better Auth has this column. We have no passwords.
    createdAt: date("created_at").notNull(),
    updatedAt: date("updated_at").notNull(),
  },
  (t) => [
    index("account_user").on(t.userId),
    uniqueIndex("account_provider").on(t.providerId, t.accountId),
  ],
);

// Sign-in codes, hashed.
export const verification = sqliteTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: date("expires_at").notNull(),
    createdAt: date("created_at").notNull(),
    updatedAt: date("updated_at").notNull(),
  },
  (t) => [index("verification_identifier").on(t.identifier)],
);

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

export const category = sqliteTable("category", {
  id: text().primaryKey(),
  slug: text().notNull().unique(),
  nameNl: text("name_nl").notNull(),
  nameEn: text("name_en"),
  nameFr: text("name_fr"),
  position: integer().notNull().default(0),
});

export const gestureCategory = sqliteTable(
  "gesture_category",
  {
    gestureId: text("gesture_id")
      .notNull()
      .references(() => gesture.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => category.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.gestureId, t.categoryId] }),
    index("gesture_category_reverse").on(t.categoryId, t.gestureId),
  ],
);

// Favorites and lessons are lists too.
export const list = sqliteTable(
  "list",
  {
    id: text().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    notes: text().notNull().default(""),
    isFavorites: integer("is_favorites").notNull().default(0),
    forTeachers: integer("for_teachers").notNull().default(0), // a lesson: every teacher can read it
    shareToken: text("share_token").unique(), // view link; NULL = not shared
    updatedAt: integer("updated_at").notNull(), // epoch ms
  },
  (t) => [
    index("list_owner").on(t.ownerId, t.updatedAt),
    uniqueIndex("list_one_favorites")
      .on(t.ownerId)
      .where(sql`is_favorites = 1`),
    index("list_lessons").on(t.updatedAt).where(sql`for_teachers = 1`),
    check("list_name", sql`length(name) BETWEEN 1 AND 80`),
    check("list_is_favorites", sql`is_favorites IN (0,1)`),
    check("list_for_teachers", sql`for_teachers IN (0,1)`),
  ],
);

export const listItem = sqliteTable(
  "list_item",
  {
    listId: text("list_id")
      .notNull()
      .references(() => list.id, { onDelete: "cascade" }),
    gestureId: text("gesture_id")
      .notNull()
      .references(() => gesture.id, { onDelete: "cascade" }),
    position: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.gestureId] }),
    index("list_item_gesture").on(t.gestureId),
  ],
);

// Private. Never in a public page, and never in the API of a gesture.
export const teacherNote = sqliteTable("teacher_note", {
  gestureId: text("gesture_id")
    .primaryKey()
    .references(() => gesture.id, { onDelete: "cascade" }),
  handshape: text().notNull().default(""),
  place: text().notNull().default(""),
  orientation: text().notNull().default(""),
  movement: text().notNull().default(""),
  note: text().notNull().default(""),
  drawing1: text("drawing_1"), // R2 key
  drawing2: text("drawing_2"),
  drawingCredit: text("drawing_credit").notNull().default(""), // who made the drawings
  updatedAt: integer("updated_at").notNull(), // epoch ms
});

// What admins did.
export const log = sqliteTable(
  "log",
  {
    id: text().primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    action: text().notNull(), // gesture.delete, user.role, ...
    targetId: text("target_id"),
    createdAt: integer("created_at").notNull(), // epoch ms
  },
  (t) => [index("log_newest").on(t.createdAt), index("log_user").on(t.userId)],
);
