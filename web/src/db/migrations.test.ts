import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, test } from "vitest";

const { EMPTY_DB, TEST_MIGRATIONS } = env as unknown as {
  EMPTY_DB: D1Database;
  TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};

/** Every table that points to a gesture. Most lose their rows when a gesture goes. */
const children = [
  "gesture_text",
  "gesture_category",
  "list_item",
  "teacher_note",
  "sponsorship",
];

const readAll = async (table: string) =>
  (await EMPTY_DB.prepare(`SELECT * FROM ${table}`).all()).results;

test("0005 moves the videos to R2 and loses nothing", async () => {
  const at = TEST_MIGRATIONS.findIndex(({ name }) => name.startsWith("0005"));
  await applyD1Migrations(EMPTY_DB, TEST_MIGRATIONS.slice(0, at));
  await EMPTY_DB.batch(
    [
      `INSERT INTO gesture (id, slug, legacy_id, video_asset_id, video_playback_id, published, updated_at)
        VALUES ('a', 'aap', 'old', 'asset', 'Play00', 1, 5), ('b', 'beer', NULL, NULL, NULL, 0, 6)`,
      "INSERT INTO gesture_text (gesture_id, locale, name, sort_name) VALUES ('a', 'nl', 'Aap', 'aap'), ('b', 'nl', 'Beer', 'beer')",
      "INSERT INTO category (id, slug, name_nl) VALUES ('c', 'dieren', 'dieren')",
      "INSERT INTO gesture_category VALUES ('a', 'c'), ('b', 'c')",
      "INSERT INTO user (id, name, email, created_at, updated_at) VALUES ('u', '', 'u@example.com', 0, 0)",
      "INSERT INTO list (id, owner_id, name, updated_at) VALUES ('l', 'u', 'Lijst', 0)",
      "INSERT INTO list_item VALUES ('l', 'a', 0), ('l', 'b', 1)",
      "INSERT INTO teacher_note (gesture_id, note, updated_at) VALUES ('a', 'x', 0)",
      "INSERT INTO sponsorship (id, gesture_id, display_name) VALUES ('s', 'a', 'Jan')",
    ].map((sql) => EMPTY_DB.prepare(sql)),
  );
  const before = await Promise.all(children.map(readAll));
  expect(before.map((rows) => rows.length)).toEqual([2, 2, 2, 1, 1]);

  await EMPTY_DB.exec(
    "INSERT INTO payment (id, status, amount_cents, email, name, locale, owed_cents, refunded_cents, created_at, paid_at) VALUES ('p', 'refunded', 5000, 'x', 'x', 'nl', 5000, 5000, 0, 1)",
  );
  await applyD1Migrations(EMPTY_DB, TEST_MIGRATIONS);
  expect(await readAll("payment")).toMatchObject([
    { refunded_cents: 5000, refunded_by_hand_cents: 0, refund_cents: 0 },
  ]);
  expect(await Promise.all(children.map(readAll))).toEqual(before);
  expect(await readAll("gesture")).toEqual([
    {
      id: "a",
      slug: "aap",
      legacy_id: "old",
      video: "videos/Play00.mp4",
      published: 1,
      updated_at: 5,
    },
    {
      id: "b",
      slug: "beer",
      legacy_id: null,
      video: null,
      published: 0,
      updated_at: 6,
    },
  ]);

  // The rules of the table are still there.
  const run = (sql: string) => EMPTY_DB.prepare(sql).run();
  await expect(
    run("UPDATE gesture SET published = 1 WHERE id = 'b'"),
  ).rejects.toThrow("gesture_published_has_video");
  await expect(
    run("UPDATE gesture SET slug = 'aap' WHERE id = 'b'"),
  ).rejects.toThrow("UNIQUE");
  await expect(
    run("UPDATE list_item SET gesture_id = 'z' WHERE gesture_id = 'b'"),
  ).rejects.toThrow("FOREIGN KEY");
});
