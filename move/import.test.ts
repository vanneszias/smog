// Everything here is made up.

// @ts-expect-error web/ has no types for Bun
import { Database } from "bun:sqlite";
// @ts-expect-error web/ has no types for Bun
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readVatNumber } from "../web/src/features/sponsoring/rules";
import { type Entry, load, toEntries } from "./guests";
import { compare, otherFiles, type Query, readExisting, toSql } from "./load";
import type { Mask } from "./mask";
import { readOptions } from "./options";
import { makePlan } from "./plan";
import { parseCsv, readBackup, readPeople, Tally } from "./read";
import { insert } from "./sql";
import { ownVideo } from "./video";

type Rows = Record<string, unknown>[];
const year = 365 * 24 * 60 * 60_000;
const start = 1_780_000_000_000;

// One small old database

const gesture = (id: string, name: string, more = {}) => ({
  _id: id,
  name,
  info: "",
  concept: [],
  categoryIds: [],
  isActive: true,
  lastUpdated: start + 0.5,
  playbackId: `video0000${id}`,
  ...more,
});
const list = (id: string, ownerId: string, more = {}) => ({
  _id: id,
  ownerId,
  name: `Secret ${id}`,
  isDefaultFavorites: false,
  visibility: "private",
  allowSharedEditing: false,
  createdAt: start,
  updatedAt: start,
  ...more,
});
const item = (listId: string, gestureId: string, position: number) => ({
  _id: `${listId}-${gestureId}`,
  listId,
  gestureId,
  position,
  createdAt: start,
});
const favorite = (userId: string, gestureId: string, createdAt = start) => ({
  _id: `${userId}-${gestureId}`,
  userId,
  gestureId,
  createdAt,
});
const sponsorship = (id: string, gestureId: string, more = {}) => ({
  _id: id,
  gestureId,
  status: "active",
  molliePaymentId: `tr_${id}`,
  paymentAmount: 5000,
  hasLogo: false,
  createdAt: start,
  updatedAt: start,
  startDate: start,
  endDate: start + year,
  durationYears: 1,
  sponsorName: "Bakkerij Brood",
  overlayText: "Bakkerij Brood",
  sponsorEmail: "Sponsor@Brood.test",
  contactFullName: "Bea Bakker",
  contactCompany: "Brood en Zonen",
  originalVideoPlaybackId: `video0000${gestureId}`,
  ...more,
});
const account = (id: string, more = {}) => ({
  _id: id,
  workosId: `workos_${id}`,
  createdAt: start,
  lastActiveAt: start,
  ...more,
});
const guest = (id: string, guestId: string) => ({
  _id: id,
  guestId,
  createdAt: start,
  lastActiveAt: start,
});

const small = (): Record<string, Rows> => ({
  users: [
    account("anna", { role: "admin" }),
    account("bob"),
    guest("gust", "guest_1"),
  ],
  categories: [
    { _id: "food", name: "Eten & drinken", isActive: true },
    { _id: "hidden", name: "Verborgen", isActive: false },
  ],
  gestures: [
    gesture("aap", "Áap ", {
      concept: ["gorilla/alle apen/"],
      info: "klimt; 'graag'\n--ja",
      categoryIds: ["food", "hidden", "deleted"],
    }),
    gesture("aap2", "aap"),
    gesture("brood", "Brood", { playbackId: "sponsorbrood" }),
    gesture("leeg", "Leeg", { playbackId: "" }),
    gesture("oud", "Oud", { isActive: false }),
  ],
  sponsorships: [
    sponsorship("s1", "brood", { sponsoredVideoPlaybackId: "sponsorbrood" }),
  ],
  gesture_lists: [
    list("annafav", "anna", { isDefaultFavorites: true }),
    list("les", "anna", {
      visibility: "shared",
      viewShareToken: "oldviewtoken",
      editShareToken: "oldedittoken",
      allowSharedEditing: true,
    }),
    list("prive", "anna", { viewShareToken: "oldprivatetoken" }),
    list("guestlist", "gust"),
  ],
  gesture_list_items: [
    item("annafav", "brood", 1),
    item("annafav", "aap", 0),
    item("les", "oud", 3),
    item("les", "aap", 2),
    item("guestlist", "aap2", 0),
  ],
  user_favorites: [
    favorite("anna", "aap2", start + 1),
    favorite("anna", "aap", start),
    favorite("gust", "brood"),
    favorite("nobody", "brood"),
  ],
  adminLogs: [],
});
const csv = `\uFEFFID,Email,First name,Last name
workos_anna,Anna@People.test,Anna,"Appel, ""de"" eerste"
workos_bob,bob@people.test,Bob,Boom
`;

function read(tables = small(), peopleCsv = csv) {
  const folder = mkdtempSync(join(tmpdir(), "smog-move-"));
  for (const [table, rows] of Object.entries(tables)) {
    mkdirSync(join(folder, table));
    const lines = rows.map((row, index) =>
      JSON.stringify({ _creationTime: start + index, ...row }),
    );
    writeFileSync(join(folder, table, "documents.jsonl"), lines.join("\n"));
  }
  const problems = new Tally();
  const backup = readBackup(folder, problems);
  return { backup, people: readPeople(peopleCsv, problems), problems };
}

// The real migrations, in memory

function newDatabase() {
  const db = new Database(":memory:");
  const folder = join(import.meta.dirname, "../web/src/db/migrations");
  const files = readdirSync(folder).filter((name) => name.endsWith(".sql"));
  for (const file of files.sort())
    db.exec(readFileSync(join(folder, file), "utf8"));
  db.exec("PRAGMA foreign_keys = ON");
  const query: Query = (sql) => sql.map((one) => db.query(one).all());
  const all = (sql: string): Rows => db.query(sql).all();
  return { db, query, all };
}

async function move(
  target = newDatabase(),
  tables = small(),
  mask: Mask = undefined,
  again = false,
) {
  const { backup, people } = read(tables);
  const existing = readExisting(target.query);
  const plan = await makePlan(backup, people, existing, mask, again);
  const sql = toSql(plan);
  if (!plan.problems.size) target.db.exec(sql);
  return { ...target, plan, sql };
}
const problemsOf = async (change: (tables: Record<string, Rows>) => void) => {
  const tables = small();
  change(tables);
  return [...(await move(undefined, tables)).plan.problems.keys()];
};
const dump = ({ all }: ReturnType<typeof newDatabase>) =>
  JSON.stringify(
    all("SELECT name FROM sqlite_schema WHERE type = 'table'").map(({ name }) =>
      all(`SELECT * FROM "${name}"`),
    ),
  );

// Gestures

test("a gesture gets its own video back", () => {
  const row = (
    time: number,
    status: string,
    own: string,
    sponsored: string,
  ) => ({
    _creationTime: time,
    status,
    originalVideoPlaybackId: own,
    sponsoredVideoPlaybackId: sponsored,
  });
  expect(ownVideo("own", [])).toBe("own");
  expect(ownVideo("", [])).toBe("");
  expect(ownVideo("a", [row(1, "active", "own", "a")])).toBe("own");
  // Not put back when it ended.
  expect(ownVideo("a", [row(1, "expired", "own", "a")])).toBe("own");
  // An admin changed the video during the year.
  expect(ownVideo("new", [row(1, "active", "own", "a")])).toBe("new");
  // The second sponsor started from the video of the first.
  expect(
    ownVideo("b", [row(1, "expired", "own", "a"), row(2, "active", "a", "b")]),
  ).toBe("own");
  expect(
    ownVideo("b", [row(1, "expired", "b", "a"), row(2, "active", "a", "b")]),
  ).toBeUndefined();
  expect(ownVideo("a", [row(1, "active", "", "a")])).toBeUndefined();
});

test("gestures and categories come in like the site makes them", async () => {
  const { all, plan } = await move();
  expect(
    all("SELECT slug, legacy_id, video, published FROM gesture ORDER BY slug"),
  ).toEqual([
    {
      slug: "aap",
      legacy_id: "aap",
      video: "videos/video0000aap.mp4",
      published: 1,
    },
    {
      slug: "aap-2",
      legacy_id: "aap2",
      video: "videos/video0000aap2.mp4",
      published: 1,
    },
    {
      slug: "brood",
      legacy_id: "brood",
      video: "videos/video0000brood.mp4",
      published: 1,
    },
    { slug: "leeg", legacy_id: "leeg", video: null, published: 0 },
    {
      slug: "oud",
      legacy_id: "oud",
      video: "videos/video0000oud.mp4",
      published: 0,
    },
  ]);
  expect(all("SELECT * FROM gesture_text WHERE name = 'Áap'")).toMatchObject([
    {
      locale: "nl",
      sort_name: "aap",
      description: "klimt; 'graag'\n--ja",
      keywords: "gorilla, alle apen",
    },
  ]);
  expect(all("SELECT slug, name_nl, name_en FROM category")).toEqual([
    { slug: "eten-drinken", name_nl: "Eten & drinken", name_en: null },
  ]);
  expect(all("SELECT * FROM gesture_category")).toHaveLength(1);
  expect(plan.playbackIds).not.toContain("sponsorbrood");
  expect(plan.playbackIds).toHaveLength(4);
});

test("a gesture that is there keeps what an admin did", async () => {
  const target = newDatabase();
  target.db.exec(`
    INSERT INTO gesture VALUES ('old-id', 'chimp', 'aap', 'videos/sponsor.mp4', 0, 5),
      ('own', 'zelf', 'aap2', 'videos/smog-1.mp4', 0, 5),
      ('other', 'brood', NULL, NULL, 0, 5),
      ('new-video', 'nieuw', 'leeg', 'videos/x.mp4', 1, 5),
      ('bare', 'kaal', 'brood', NULL, 0, 5);
    INSERT INTO gesture_text (gesture_id, locale, name, sort_name)
      VALUES ('old-id', 'nl', 'Chimp', 'chimp'), ('old-id', 'en', 'Monkey', 'monkey');
    INSERT INTO category (id, slug, name_nl, name_en)
      VALUES ('old-food', 'eten-drinken', 'Eten', 'Food');`);
  const { all, plan } = await move(target);
  expect(
    all("SELECT * FROM gesture WHERE id NOT LIKE '%-%-%' ORDER BY id"),
  ).toMatchObject([
    {
      id: "bare",
      slug: "kaal",
      video: "videos/video0000brood.mp4",
      published: 1,
    },
    { id: "new-video", video: "videos/x.mp4", published: 1, updated_at: 5 },
    // The video of the sponsor goes, the choice to hide it stays.
    {
      id: "old-id",
      slug: "chimp",
      video: "videos/video0000aap.mp4",
      published: 0,
    },
    { id: "other", legacy_id: null, video: null },
    { id: "own", video: "videos/smog-1.mp4", published: 0, updated_at: 5 },
  ]);
  expect(plan.playbackIds).not.toContain("video0000aap2");
  expect(
    all(
      "SELECT name FROM gesture_text WHERE gesture_id = 'old-id' ORDER BY locale",
    ),
  ).toEqual([{ name: "Monkey" }, { name: "Chimp" }]);
  expect(all("SELECT id, name_en FROM category")).toEqual([
    { id: "old-food", name_en: "Food" },
  ]);
});

test("two categories with one slug are refused, on every run", async () => {
  const twins = (tables: Record<string, Rows>) =>
    tables.categories?.push(
      { _id: "x", name: "eten en drinken", isActive: true },
      { _id: "y", name: "Eten: en drinken", isActive: true },
    );
  const problem = "categories: two with the same slug";
  expect(await problemsOf(twins)).toEqual([problem]);
  const target = newDatabase();
  target.db.exec(
    "INSERT INTO category (id, slug, name_nl) VALUES ('c', 'eten-en-drinken', 'x')",
  );
  const tables = small();
  twins(tables);
  expect([...(await move(target, tables)).plan.problems.keys()]).toEqual([
    problem,
  ]);
});

// People and lists

test("accounts move, guests and accounts without an email do not", async () => {
  const tables = small();
  tables.users?.push(account("carl"));
  tables.gesture_lists?.push(
    list("carls", "carl"),
    list("carlopen", "carl", {
      visibility: "shared",
      viewShareToken: "carltoken",
    }),
    list("carlfav", "carl", {
      isDefaultFavorites: true,
      visibility: "shared",
      viewShareToken: "carlfavtoken",
    }),
  );
  tables.user_favorites?.push(favorite("carl", "aap"));
  const { all, plan } = await move(undefined, tables);
  expect(
    all(
      "SELECT email, name, role, locale, email_verified FROM user WHERE email LIKE '%.test' ORDER BY email",
    ),
  ).toEqual([
    {
      email: "anna@people.test",
      name: 'Anna Appel, "de" eerste',
      role: "admin",
      locale: "nl",
      email_verified: 1,
    },
    {
      email: "bob@people.test",
      name: "Bob Boom",
      role: "user",
      locale: "nl",
      email_verified: 1,
    },
  ]);
  expect(plan.notes.get("accounts skipped, not in the CSV")).toBe(1);
  expect(plan.notes.get("lists skipped, account not in the CSV")).toBe(1);
  expect(plan.notes.get("favorites skipped, account not in the CSV")).toBe(1);
  expect(plan.notes.get("favorites skipped, of nobody")).toBe(1);
  // What they shared keeps working.
  expect(
    all(`SELECT share_token FROM list JOIN user ON user.id = owner_id
      WHERE email = 'oude-gedeelde-lijsten@example.invalid' ORDER BY share_token`),
  ).toEqual([{ share_token: "carlfavtoken" }, { share_token: "carltoken" }]);
  expect(plan.notes.get("not in the CSV: shared lists, in the database")).toBe(
    2,
  );
});

test("an account that is there is found by email and keeps its role", async () => {
  const target = newDatabase();
  target.db.exec(`
    INSERT INTO user (id, name, email, role, created_at, updated_at)
      VALUES ('mine', 'Me', 'bob@people.test', 'admin', 1, 1);
    INSERT INTO list (id, owner_id, name, is_favorites, updated_at)
      VALUES ('myfav', 'mine', 'Favorites', 1, 1);
    INSERT INTO gesture (id, slug, legacy_id, updated_at)
      VALUES ('a', 'a', 'aap', 1), ('b', 'b', 'brood', 1);
    INSERT INTO list_item VALUES ('myfav', 'b', 1);`);
  const tables = small();
  tables.user_favorites?.push(favorite("bob", "aap"), favorite("bob", "brood"));
  const { all } = await move(target, tables);
  expect(
    all("SELECT id, name, role FROM user WHERE email = 'bob@people.test'"),
  ).toEqual([{ id: "mine", name: "Me", role: "admin" }]);
  expect(
    all(
      "SELECT gesture_id FROM list_item WHERE list_id = 'myfav' ORDER BY position",
    ),
  ).toEqual([{ gesture_id: "a" }, { gesture_id: "b" }]); // the old ones are older
});

const slugsIn = (which: string) =>
  `SELECT slug FROM list_item JOIN list ON list.id = list_id
    JOIN gesture ON gesture.id = gesture_id WHERE ${which} ORDER BY position`;

test("favorites are the list and then what was not in it yet", async () => {
  const { all } = await move();
  expect(all(slugsIn("is_favorites = 1")).map(({ slug }) => slug)).toEqual([
    "aap",
    "brood",
    "aap-2",
  ]);
  expect(all("SELECT id FROM list WHERE is_favorites = 1")).toHaveLength(1);
});

test("a list keeps its order and view link, a private one stays private", async () => {
  const { all, plan } = await move();
  expect(all(slugsIn("list.name = 'Secret les'"))).toEqual([
    { slug: "aap" },
    { slug: "oud" },
  ]);
  expect(
    all(
      "SELECT name, share_token FROM list WHERE is_favorites = 0 ORDER BY name",
    ),
  ).toEqual([
    { name: "Secret les", share_token: "oldviewtoken" },
    { name: "Secret prive", share_token: null },
  ]);
  expect(plan.notes.get("lists: old link of a private list dropped")).toBe(1);
});

test("guests go in a file, and two rows of one guest go together", async () => {
  const tables = small();
  tables.users?.push(guest("gust2", "guest_1"), guest("empty", "guest_2"));
  tables.user_favorites?.push(
    favorite("gust2", "aap"),
    favorite("gust2", "brood"),
  );
  const { all, plan } = await move(undefined, tables);
  expect(plan.guests).toEqual([
    {
      id: createHash("sha256").update("guest_1").digest("hex"),
      favorites: ["brood", "aap"],
      lists: [{ name: "Secret guestlist", items: ["aap-2"] }],
    },
  ]);
  expect(all("SELECT id FROM user")).toHaveLength(2);
});

test("a shared list of a guest keeps its link, with an owner nobody can be", async () => {
  const tables = small();
  const shared = { visibility: "shared", viewShareToken: "guesttoken" };
  tables.gesture_lists = [
    list("open", "gust", shared),
    list("closed", "gust", { viewShareToken: "closedtoken" }),
    list("gustfav", "gust", {
      ...shared,
      viewShareToken: "guestfavtoken",
      isDefaultFavorites: true,
    }),
  ];
  tables.gesture_list_items = [
    item("open", "aap2", 0),
    item("gustfav", "aap", 0),
  ];
  const lists = `SELECT list.name, share_token, is_favorites, email, role,
      (SELECT count(*) FROM list_item WHERE list_id = list.id) AS items
    FROM list JOIN user ON user.id = owner_id
    WHERE share_token IS NOT NULL ORDER BY items`;
  const owner = {
    is_favorites: 0,
    email: "oude-gedeelde-lijsten@example.invalid",
    role: "user",
  };
  const { all, plan } = await move(undefined, tables);
  expect(all(lists)).toEqual([
    { ...owner, name: "Secret open", share_token: "guesttoken", items: 1 },
    { ...owner, name: "Favorieten", share_token: "guestfavtoken", items: 2 },
  ]);
  expect(plan.guests[0]?.lists.map(({ name }) => name)).toEqual([
    "Secret open",
    "Secret closed",
  ]);

  const masked = await move(undefined, tables, { keep: new Set() });
  expect(masked.all(lists)).toMatchObject([
    owner,
    { ...owner, name: "Favorieten" },
  ]);
  const text = readable(masked.sql);
  expect(text).not.toContain("Secret");
  expect(text).not.toContain("guesttoken");
  expect(text).not.toContain("guestfavtoken");
});

test("shared favorites become a normal list that has the link", async () => {
  const tables = small();
  Object.assign(tables.gesture_lists?.[0] ?? {}, {
    visibility: "shared",
    viewShareToken: "favtoken",
  });
  const { all } = await move(undefined, tables);
  expect(
    all("SELECT name, share_token FROM list WHERE is_favorites = 1"),
  ).toEqual([{ name: "Favorites", share_token: null }]);
  expect(
    all("SELECT name, is_favorites FROM list WHERE share_token = 'favtoken'"),
  ).toEqual([{ name: "Favorieten (gedeeld)", is_favorites: 0 }]);
  expect(all(slugsIn("share_token = 'favtoken'"))).toEqual(
    all(slugsIn("is_favorites = 1")),
  );

  // 100 lists of their own, so there is no room for one more.
  for (let n = 0; n < 98; n++)
    tables.gesture_lists?.push(list(`more${n}`, "anna"));
  expect((await move(undefined, tables)).plan.problems).toEqual(
    new Tally([["gesture_lists: no room for the shared favorites", 1]]),
  );
});

test("it stops when a gesture has another sponsor in the new database", async () => {
  const target = newDatabase();
  target.db.exec(`
    INSERT INTO gesture VALUES ('x', 'brood', 'brood', 'videos/x.mp4', 1, 5);
    INSERT INTO sponsorship (id, gesture_id, display_name, status)
      VALUES ('test', 'x', 'Test', 'review');`);
  const before = dump(target);
  const { plan } = await move(target);
  expect([...plan.problems.keys()]).toEqual([
    'sponsorships: the new database has another one that did not end for gesture "brood". End it there first',
  ]);
  expect(dump(target)).toBe(before);
  target.db.exec(
    "UPDATE sponsorship SET status = 'ended', end_reason = 'cancelled'",
  );
  expect((await move(target)).plan.problems.size).toBe(0);
});

test("a look at the new database only reads", () => {
  readExisting((sql) => {
    for (const one of sql) expect(one).toMatch(/^SELECT [^;]+$/);
    return [];
  });
});

// Sponsoring

test("one payment for all gestures that were paid together", async () => {
  const tables = small();
  tables.sponsorships = [
    sponsorship("s1", "aap", {
      molliePaymentId: "tr_1",
      paymentAmount: 6000,
      hasLogo: true,
    }),
    sponsorship("s2", "brood", {
      molliePaymentId: "tr_1",
      paymentAmount: 6000,
      hasLogo: true,
    }),
  ];
  const { all, plan } = await move(undefined, tables);
  expect(all("SELECT * FROM payment")).toMatchObject([
    {
      mollie_id: "tr_1",
      status: "paid",
      amount_cents: 12000,
      email: "sponsor@brood.test",
      refund_cents: 0,
      paid_at: start,
      marked_paid_at: null,
    },
  ]);
  expect(
    all(
      "SELECT DISTINCT status, slot, display_name, logo, ends_at FROM sponsorship",
    ),
  ).toEqual([
    {
      status: "approved",
      slot: "current",
      display_name: "Bakkerij Brood",
      logo: null,
      ends_at: start + year,
    },
  ]);
  expect(plan.logos).toEqual(["aap\tBakkerij Brood", "brood\tBakkerij Brood"]);
});

test("an empty payment id is no payment", async () => {
  const tables = small();
  const none = { molliePaymentId: "" };
  tables.sponsorships = [
    sponsorship("a", "aap", none),
    sponsorship("b", "brood", none),
  ];
  const { all, plan } = await move(undefined, tables);
  expect(plan.problems.size).toBe(0);
  expect(all("SELECT payment_id FROM sponsorship")).toEqual([
    { payment_id: null },
    { payment_id: null },
  ]);
  // Each one is looked at, not only the first.
  Object.assign(tables.sponsorships[1] ?? {}, { status: "pending_payment" });
  expect([...(await move(undefined, tables)).plan.problems.keys()]).toEqual([
    "sponsorships: waits for money without a payment",
  ]);
});

test("every old status gets its new one", async () => {
  const tables = small();
  const never = { startDate: 0 };
  tables.sponsorships = [
    sponsorship("a", "aap", { status: "pending_approval", ...never }),
    sponsorship("b", "aap", { status: "cancelled", ...never }),
    sponsorship("c", "aap", { status: "rejected", ...never }),
    sponsorship("d", "aap", { status: "expired" }),
    sponsorship("e", "aap", { status: "expired", updatedAt: start + year }),
    sponsorship("f", "aap2", { status: "pending_payment", ...never }),
    sponsorship("g", "brood", { molliePaymentId: undefined }),
  ];
  tables.adminLogs = [
    {
      _id: "l",
      action: "mark_paid_manually",
      targetId: "c",
      createdAt: start + 7,
    },
  ];
  const { all, plan } = await move(undefined, tables);
  expect(otherFiles(plan)["check-payments.txt"]).toEqual(["tr_c"]);
  expect(
    all(`SELECT sponsorship.status || ' ' || coalesce(end_reason, '-') || ' '
      || coalesce(payment.status, 'none') || ' ' || (starts_at IS NOT NULL) AS state
      FROM sponsorship LEFT JOIN payment ON payment.id = payment_id
      ORDER BY sponsorship.rowid`).map(({ state }) => state),
  ).toEqual([
    "review - paid 0",
    "ended unpaid failed 0",
    "ended rejected paid 0",
    "ended cancelled paid 1",
    "ended expired paid 1",
    "unpaid - open 0",
    "approved - none 1",
  ]);
  expect(
    all("SELECT paid_at, marked_paid_at FROM payment WHERE mollie_id = 'tr_c'"),
  ).toEqual([{ paid_at: start + 7, marked_paid_at: start + 7 }]);
  // We never make up what went back. Mollie tells that later.
  expect(
    all(`SELECT DISTINCT owed_cents, refunded_cents, refunded_by_hand_cents
      FROM payment`),
  ).toEqual([{ owed_cents: 0, refunded_cents: 0, refunded_by_hand_cents: 0 }]);
});

// The mask

const invoice = {
  invoiceRequested: true,
  invoiceName: "Brood Facturen",
  invoiceEmail: "facturen@brood.test",
  invoiceVatNumber: "BE0123456749",
};
const secrets = [
  ...["anna@people.test", "bob@people.test", "Appel", "Bob", "workos_"],
  ...["Secret", "oldviewtoken", "oldedittoken", "guest_1", "tr_s1"],
  ...[
    "Bea Bakker",
    "Brood en Zonen",
    "Brood Facturen",
    "brood.test",
    "0123456749",
  ],
];
/** Also reads the text that is written in hex. */
const readable = (sql: string) =>
  sql.replace(/x'([\da-f]*)'/g, (_, hex) => Buffer.from(hex, "hex").toString());

test("a mask leaves nothing of a person", async () => {
  const tables = small();
  Object.assign(tables.sponsorships?.[0] ?? {}, invoice);
  const open = await move(undefined, tables);
  const openText = `${readable(open.sql)} ${dump(open)}`;
  // These three never go in the database, also without a mask.
  const never = ["workos_", "oldedittoken", "guest_1"];
  expect(secrets.filter((secret) => !openText.includes(secret))).toEqual(never);

  const masked = await move(undefined, tables, { keep: new Set() });
  const files = JSON.stringify(otherFiles(masked.plan));
  const text = `${readable(masked.sql)} ${dump(masked)} ${files}`.toLowerCase();
  expect(
    secrets.filter((secret) => text.includes(secret.toLowerCase())),
  ).toEqual([]);
  expect(text).toContain("bakkerij brood"); // everyone may see this

  const [payment] = masked.all("SELECT vat_number, email FROM payment");
  expect(readVatNumber(String(payment?.vat_number))).toBeDefined();
  const [user] = masked.all("SELECT id, email FROM user");
  expect(user?.email).toBe(`${user?.id}@example.invalid`);
  const admins = "SELECT id FROM user WHERE role = 'admin'";
  expect(open.all(admins)).toHaveLength(1);
  expect(masked.all(admins)).toEqual([]); // so they get no emails
  expect(
    masked.all("SELECT share_token FROM list WHERE share_token IS NOT NULL"),
  ).toHaveLength(1);
});

test("a mask hides the name of a sponsor that nobody saw", async () => {
  const tables = small();
  const shown = [
    sponsorship("a", "aap", { overlayText: "Shown 1", sponsorName: "Shown 1" }),
    sponsorship("b", "aap2", { status: "expired", overlayText: "Shown 2" }),
    sponsorship("c", "aap2", {
      status: "expired",
      updatedAt: start + year,
      overlayText: "Shown 3",
    }),
  ];
  const hidden = [
    "pending_approval",
    "pending_payment",
    "rejected",
    "cancelled",
  ];
  tables.sponsorships = [
    ...shown,
    ...hidden.map((status, index) =>
      sponsorship(status, index ? "oud" : "brood", {
        status,
        startDate: 0,
        overlayText: "Hidden",
        hasLogo: true,
        paymentAmount: 6000,
      }),
    ),
  ];
  const { all, plan } = await move(undefined, tables, { keep: new Set() });
  const names = all("SELECT display_name FROM sponsorship ORDER BY rowid").map(
    ({ display_name }) => display_name,
  );
  expect(names.slice(0, 3)).toEqual(["Shown 1", "Shown 2", "Shown 3"]);
  expect(names).toHaveLength(7);
  expect(names).not.toContain("Hidden");
  expect(plan.logos).toHaveLength(1);
  expect(plan.logos[0]).not.toContain("Hidden");
});

test("our server takes a masked id of Mollie", async () => {
  const masked = await move(undefined, small(), { keep: new Set() });
  const [payment] = masked.all("SELECT mollie_id FROM payment");
  expect(payment?.mollie_id).toMatch(/^tr_\w{1,64}$/); // MollieId in web/
});

test("staging is masked unless you say --real, and production never is", () => {
  const files = { backup: "b", users: "u" };
  const maskOf = (typed: object) => {
    try {
      return Boolean(readOptions({ ...files, ...typed }).mask);
    } catch {
      return "refused";
    }
  };
  expect(maskOf({ env: "staging" })).toBe(true);
  expect(maskOf({ env: "staging", real: true })).toBe(false);
  expect(maskOf({ local: true })).toBe(false);
  expect(maskOf({ local: true, mask: true })).toBe(true);
  expect(maskOf({ env: "staging", mask: true, real: true })).toBe("refused");
  expect(maskOf({ env: "production" })).toBe("refused");
  expect(maskOf({ env: "production", real: true })).toBe(false);
  for (const wrong of [
    { mask: true },
    { real: true, mask: true },
    { real: true, again: true },
    { real: true, keep: ["me@example.com"] },
  ]) {
    expect(maskOf({ env: "production", ...wrong })).toBe("refused");
  }
  expect(maskOf({ env: "other", real: true })).toBe("refused");
  expect(maskOf({})).toBe("refused");
});

// Safe

const ranBefore =
  "the import ran before: its people, lists or payments are there";
const nobody: Mask = { keep: new Set() };

test("it runs once, and a second time it writes nothing", async () => {
  for (const mask of [undefined, nobody]) {
    const target = newDatabase();
    await move(target, small(), mask);
    const before = dump(target);
    for (const next of [
      mask,
      undefined,
      { keep: new Set(["anna@people.test"]) },
    ]) {
      const { plan } = await move(target, small(), next);
      expect([...plan.problems.keys()]).toEqual([ranBefore]);
    }
    expect(dump(target)).toBe(before);
  }
  // One row is enough.
  for (const table of ["list", "payment", "user"]) {
    const target = newDatabase();
    await move(target);
    for (const other of ["sponsorship", "payment", "list", "user"]) {
      if (other !== table && !(table === "list" && other === "user")) {
        target.db.exec(`DELETE FROM ${other}`);
      }
    }
    expect((await move(target)).plan.problems.has(ranBefore)).toBe(true);
  }
});

test("--again takes the new facts, and makes masked people real", async () => {
  const target = newDatabase();
  const tables = small();
  const open = sponsorship("s2", "aap", {
    status: "pending_payment",
    startDate: 0,
  });
  tables.sponsorships?.push(open);
  await move(target, tables, nobody);

  Object.assign(tables.gesture_lists?.[1] ?? {}, { visibility: "private" });
  Object.assign(open, { status: "pending_approval" });
  const mask = { keep: new Set(["anna@people.test"]) };
  const { plan } = await move(target, tables, mask, true);
  expect(plan.problems.size).toBe(0);
  const { counts, brokenLinks } = compare(target.query, plan.rows);
  expect(counts.filter((row) => row.wrong)).toEqual([]);
  expect(brokenLinks).toBe(0);
  expect(
    target.all("SELECT email FROM user WHERE email NOT LIKE '%.invalid'"),
  ).toEqual([{ email: "anna@people.test" }]);
  expect(
    target.all("SELECT id FROM list WHERE share_token IS NOT NULL"),
  ).toEqual([]);
  expect(target.all("SELECT id FROM payment WHERE status = 'open'")).toEqual(
    [],
  );

  const again = await move(target, tables, undefined, true);
  expect(again.plan.problems.size).toBe(0);
  expect(
    target.all("SELECT id FROM user WHERE email LIKE '%.invalid'"),
  ).toEqual([]);
  const fresh = await move(undefined, tables);
  expect(dump(target)).toBe(dump(fresh));
});

test("--again leaves alone what people made in the new app", async () => {
  const target = newDatabase();
  target.db.exec(`
    INSERT INTO user (id, name, email, role, created_at, updated_at)
      VALUES ('mine', 'Me', 'anna@people.test', 'teacher', 1, 1);
    INSERT INTO list (id, owner_id, name, is_favorites, updated_at)
      VALUES ('mylist', 'mine', 'Mine', 0, 1);
    INSERT INTO gesture (id, slug, updated_at) VALUES ('g', 'g', 1);
    INSERT INTO list_item VALUES ('mylist', 'g', 1);
    INSERT INTO payment (id, status, amount_cents, email, name, locale, created_at)
      VALUES ('mypay', 'open', 5000, 'x@people.test', 'X', 'nl', 1);
    INSERT INTO sponsorship (id, payment_id, gesture_id, display_name)
      VALUES ('myspon', 'mypay', 'g', 'X');`);
  const mine = () =>
    ["user", "list", "payment", "sponsorship"].map((table) =>
      target.all(`SELECT * FROM ${table} WHERE id LIKE 'my%' OR id = 'mine'`),
    );
  const before = mine();
  // First masked, so her real account is not found. Then it is.
  await move(target, small(), nobody);
  const keep = { keep: new Set(["anna@people.test"]) };
  const gestures = target.all("SELECT * FROM gesture");
  for (let time = 0; time < 2; time++) {
    const { plan } = await move(target, small(), keep, true);
    expect(plan.problems.size).toBe(0);
    expect(mine()).toEqual(before);
    expect(target.all("SELECT * FROM gesture")).toEqual(gestures);
    expect(
      target.all("SELECT name FROM list WHERE owner_id = 'mine' ORDER BY name"),
    ).toEqual([
      { name: "Favorites" },
      { name: "Mine" },
      { name: "Secret les" },
      { name: "Secret prive" },
    ]);
    expect(target.all("SELECT id FROM user")).toHaveLength(2);
  }
});

test("the last check sees every column", async () => {
  const target = newDatabase();
  const { plan } = await move(target);
  const wrong = () =>
    compare(target.query, plan.rows).counts.flatMap((row) =>
      row.wrong ? [row.table] : [],
    );
  expect(wrong()).toEqual([]);
  for (const [table, change] of [
    ["list", "UPDATE list SET share_token = 'x' WHERE share_token IS NOT NULL"],
    ["payment", "UPDATE payment SET status = 'failed'"],
    ["user", "UPDATE user SET role = 'teacher'"],
  ] as const) {
    target.db.exec(change);
    expect(wrong()).toContain(table);
  }
});

test("an error never shows a value", () => {
  const folder = mkdtempSync(join(tmpdir(), "smog-move-"));
  for (const [table, rows] of Object.entries(small())) {
    mkdirSync(join(folder, table));
    const lines = rows.map((row) =>
      JSON.stringify({ _creationTime: 1, ...row }),
    );
    if (table === "users") lines.splice(1, 0, '{"email": SecretPerson');
    writeFileSync(join(folder, table, "documents.jsonl"), lines.join("\n"));
  }
  const people = join(folder, "people.csv");
  writeFileSync(people, csv);
  const run = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [
        join(import.meta.dirname, "import.ts"),
        "--local",
        "--out",
        folder,
        ...args,
      ],
      { encoding: "utf8" },
    );
    expect(status).toBe(1);
    expect(stdout + stderr).not.toContain("SecretPerson");
    return stdout + stderr;
  };
  expect(run("--backup", folder, "--users", people)).toContain(
    "users: line 2 is not JSON",
  );
  writeFileSync(people, `${csv}"SecretPerson"x,\n`);
  run("--backup", folder, "--users", people);
  run("--backup", folder, "--users", people, "SecretPerson");
  run("--backup", folder, "--users", people, "--SecretPerson");
  run("--backup", folder, "--users", join(folder, "SecretPerson"));
});

test("it stops on what it does not expect", async () => {
  const change =
    (table: string, more: object) => (tables: Record<string, Rows>) =>
      Object.assign(tables[table]?.[0] ?? {}, more);
  const cases: [string, object, string][] = [
    ["sponsorships", { status: "odd" }, "sponsorships: unknown status"],
    [
      "sponsorships",
      { overlayText: "x".repeat(36) },
      "sponsorships: overlayText does not fit",
    ],
    ["sponsorships", { gestureId: "gone" }, "sponsorships: no gesture"],
    [
      "sponsorships",
      { paymentAmount: 4000 },
      "sponsorships: strange paymentAmount",
    ],
    [
      "gesture_list_items",
      { gestureId: "gone" },
      "gesture_list_items: no gesture",
    ],
    ["gesture_lists", { ownerId: "gone" }, "gesture_lists: no owner"],
    ["users", { role: "boss" }, "users: unknown role"],
  ];
  for (const [table, more, problem] of cases) {
    expect(await problemsOf(change(table, more))).toContain(problem);
  }
  expect(
    await problemsOf(({ gesture_lists }) => {
      Object.assign(gesture_lists?.[1] ?? {}, { name: "x".repeat(81) });
    }),
  ).toEqual(["gesture_lists: name or notes do not fit"]);
  expect(
    await problemsOf(({ sponsorships }) => {
      sponsorships?.push(sponsorship("s2", "brood"));
    }),
  ).toEqual(["sponsorships: two at once for one gesture"]);

  const tables = small();
  Object.assign(tables.users?.[0] ?? {}, { phone: "1", createdAt: "now" });
  expect([...read(tables).problems.keys()]).toEqual([
    "users: unknown field phone",
    "users: wrong createdAt",
  ]);
});

test("a CSV with quotes, commas and new lines", () => {
  expect(parseCsv('a,b,c\r\n"x, ""y""\nz",,3\r\n,,\r\n')).toEqual([
    { a: 'x, "y"\nz', b: "", c: "3" },
    { a: "", b: "", c: "" },
  ]);
});

test("SQL is cut in statements that D1 takes, and keeps every text", () => {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, x TEXT) STRICT");
  const odd = [
    "'; DROP TABLE t; --",
    "/* a */",
    "é 🙂\r\n\\",
    "a--b",
    "",
    "x".repeat(300),
  ];
  const rows = Array.from({ length: 1200 }, (_, id) => ({
    id,
    x: odd[id % odd.length] ?? "",
  }));
  const sql = insert("t", rows);
  const statements = sql.split(";").filter((one) => one.trim());
  expect(statements.length).toBeGreaterThan(1);
  for (const one of statements) {
    expect(Buffer.byteLength(one)).toBeLessThan(100_000);
    db.exec(one);
  }
  expect(db.query("SELECT * FROM t").all()).toEqual(rows);
});

test("guests go to KV under their hash, for a year, and masked on staging", () => {
  const id = "a".repeat(64);
  const line = (name: string) =>
    `${JSON.stringify({ id, favorites: ["aap"], lists: [{ name, items: ["eten"] }] })}\n`;
  const [entry] = toEntries(line("Lijst 1"), "staging", 5000);
  expect(entry).toMatchObject({ key: id, expiration: 31_536_005 });
  expect(JSON.parse(entry?.value ?? "")).toEqual({
    favorites: ["aap"],
    lists: [{ name: "Lijst 1", items: ["eten"] }],
  });
  expect(toEntries(line("Secret"))).toHaveLength(1);
  expect(toEntries(line("Secret"), "production")).toHaveLength(1);
  expect(() => toEntries(line("Lijst 1"), "production")).toThrow("masked");
  expect(() => toEntries(line("Secret"), "staging")).toThrow("real names");
  expect(() => toEntries('{"id":"guest_1","lists":[]}')).toThrow("SHA-256");
  expect(() => toEntries("")).toThrow("empty");
});

/** A made-up KV that loses some keys, like Wrangler does without a word. */
function fakeKv(lost: (key: string, times: number) => boolean) {
  const keys = new Map<string, number | undefined>();
  const times = new Map<string, number>();
  const steps: string[] = [];
  return {
    keys,
    steps,
    put(entries: Entry[]) {
      steps.push(`put ${entries.map(({ key }) => key).join()}`);
      for (const { key, expiration } of entries) {
        times.set(key, (times.get(key) ?? 0) + 1);
        if (!lost(key, times.get(key) ?? 0)) keys.set(key, expiration);
      }
    },
    list: () => [...keys].map(([name, expiration]) => ({ name, expiration })),
    async wait(seconds: number) {
      steps.push(`wait ${seconds}`);
    },
  };
}
const twoGuests = [
  { key: "a", value: "{}", expiration: 1000 },
  { key: "b", value: "{}", expiration: 1000 },
];

test("guests that got lost are written again, and only then it says loaded", async () => {
  const kv = fakeKv((key, times) => key !== "a" && times === 1);
  await load(kv, twoGuests, false);
  expect(kv.steps).toEqual([
    "put a,b",
    "put b",
    "wait 20",
    "wait 120",
    "put loaded",
    "put loaded",
    "wait 20",
  ]);
  expect([...kv.keys.keys()]).toEqual(["a", "b", "loaded"]);
});

test("a guest that stays away stops it, without loaded", async () => {
  const kv = fakeKv((key) => key === "b");
  await expect(load(kv, twoGuests, false)).rejects.toThrow("1 of 2");
  expect(kv.keys.has("loaded")).toBe(false);
});

test("no long wait on your own computer, or when it was loaded before", async () => {
  const local = fakeKv(() => false);
  await load(local, twoGuests, true);
  expect(local.steps).toEqual(["put a,b", "put loaded"]);

  // An old copy of a guest is not enough.
  const again = fakeKv((key, times) => key === "b" && times === 1);
  again.keys.set("b", 10).set("loaded", undefined);
  await load(again, twoGuests, false);
  expect(again.steps).toEqual(["put a,b", "put b", "wait 20"]);
});
