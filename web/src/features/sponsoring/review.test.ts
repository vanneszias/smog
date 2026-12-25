import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { call } from "../../api/test-client";
import { deleteAccount, type User } from "../account/account";
import { deleteGesture } from "../admin/gestures";
import { getLog } from "../admin/log";
import { actionsOn, makeUser, refuses } from "../admin/test-admin";
import { cleanUp } from "../cleanup";
import { findSponsorships } from "./find";
import { getLogo, logoType } from "./logo";
import {
  approve,
  fixSponsorship,
  markPaid,
  markRefunded,
  readFixForm,
  reject,
  stop,
} from "./review";
import { day, maxLogoBytes, year } from "./rules";
import {
  back,
  catchMail,
  checkout,
  clearSponsoring,
  pay,
  paymentOf,
  png,
  sponsorshipOf,
  startMollie,
  statesOf,
} from "./test-mollie";

const { DB, FILES } = env;
let admin: string;
let mail: ReturnType<typeof catchMail>;

beforeEach(async () => {
  await clearSponsoring();
  startMollie();
  mail = catchMail();
  admin = await makeUser("admin", "Ann");
});
afterEach(() => vi.restoreAllMocks());

const publicAnswers = async () => {
  const paths = ["/api/gestures", "/api/gestures/aap", "/api/search?q=aap"];
  const answers = await Promise.all(paths.map((path) => call("GET", path)));
  return Promise.all(answers.map((answer) => answer.text()));
};
const idOf = (logo: string | null) => String(logo).replace("logos/", "");

test("visitors see a sponsor only after approval and in its year", async () => {
  const { id, mollieId } = await checkout(["aap"], { logo: png() });
  const { logo } = await sponsorshipOf(id);
  const isPublic = async () => {
    const answers = await publicAnswers();
    const file = await getLogo(env, idOf(logo), false).catch(() => undefined);
    const shown = answers.filter((text) => text.includes("Bakkerij Jan"));
    for (const text of answers) {
      expect(text).not.toMatch(/jan@example|Jan Peeters|tr_|payment/);
    }
    await file?.arrayBuffer(); // the test wants every file read
    expect(shown.length).toBe(file ? answers.length : 0);
    return Boolean(file);
  };
  expect(await isPublic()).toBe(false);
  await pay(mollieId);
  expect(await isPublic()).toBe(false);
  const forAdmin = await getLogo(env, idOf(logo), true);
  expect(forAdmin.httpMetadata?.contentType).toBe("image/png");
  await forAdmin.arrayBuffer();

  await approve(DB, admin, id);
  expect(await isPublic()).toBe(true);
  expect(await (await call("GET", "/api/gestures/aap")).json()).toMatchObject({
    sponsor: { name: "Bakkerij Jan", logoUrl: `http://localhost/${logo}` },
  });

  const { ends_at } = await sponsorshipOf(id);
  const now = vi.spyOn(Date, "now").mockReturnValue(ends_at);
  expect(await isPublic()).toBe(false);
  now.mockReturnValue(ends_at - 1);
  expect(await isPublic()).toBe(true);
  now.mockRestore();
});

/** A WebP with these parts: its name, how long it is, and its first bytes. */
function webp(...parts: [string, number, number[]][]) {
  const bytes = parts.flatMap(([name, size, start]) => [
    ...new TextEncoder().encode(name),
    ...[size, 0, 0, 0],
    ...Object.assign(Array<number>(size).fill(0), start),
  ]);
  const view = new DataView(new ArrayBuffer(12 + bytes.length));
  view.setUint32(0, 0x52494646);
  view.setUint32(4, 4 + bytes.length, true);
  view.setUint32(8, 0x57454250);
  new Uint8Array(view.buffer).set(bytes, 12);
  return view.buffer;
}
const low = (size: number) => [size & 255, size >> 8];
const vp8 = (width: number, height: number): [string, number, number[]] => [
  "VP8 ",
  10,
  [0, 0, 0, 0x9d, 0x01, 0x2a, ...low(width), ...low(height)],
];
const vp8l = (width: number, height: number): [string, number, number[]] => {
  const bits = (width - 1) | ((height - 1) << 14);
  const bytes = [0, 8, 16, 24].map((by) => (bits >>> by) & 255);
  return ["VP8L", 6, [0x2f, ...bytes]];
};
const vp8x = (width: number, height: number): [string, number, number[]] => [
  "VP8X",
  10,
  [0, 0, 0, 0, ...low(width - 1), 0, ...low(height - 1), 0],
];

test("a logo is a real PNG, JPEG or WebP up to 2 MiB, never an SVG", async () => {
  expect(logoType(await png(maxLogoBytes).arrayBuffer())).toBe("image/png");
  expect(logoType(await png(maxLogoBytes + 1).arrayBuffer())).toBeUndefined();
  for (const text of [
    "",
    "<svg xmlns='http://www.w3.org/2000/svg'/>",
    "GIF89a",
  ]) {
    const bytes = new TextEncoder().encode(text.padEnd(60)).buffer;
    expect(logoType(bytes)).toBeUndefined();
  }
});

test("a logo is at most 2000 pixels wide and high", async () => {
  const pngOf = async (width: number, height: number) => {
    const bytes = await png().arrayBuffer();
    new DataView(bytes).setUint32(16, width);
    new DataView(bytes).setUint32(20, height);
    return bytes;
  };
  const jpegOf = async (width: number, height: number) => {
    const view = new DataView(new ArrayBuffer(23));
    view.setUint32(0, 0xffd8ffc0);
    view.setUint16(4, 17);
    view.setUint16(7, height);
    view.setUint16(9, width);
    view.setUint16(21, 0xffd9);
    return view.buffer;
  };
  const kinds = [
    pngOf,
    jpegOf,
    async (w: number, h: number) => webp(vp8(w, h)),
    async (w: number, h: number) => webp(vp8l(w, h)),
    async (w: number, h: number) => webp(vp8x(w, h), vp8(w, h)),
    async (w: number, h: number) => webp(vp8x(w, h), vp8(9, 9)),
    async (w: number, h: number) => webp(vp8x(9, 9), vp8l(w, h)),
  ];
  for (const make of kinds) {
    expect(logoType(await make(2000, 2000))).toMatch(/^image/);
    expect(logoType(await make(2001, 1))).toBeUndefined();
    expect(logoType(await make(1, 2001))).toBeUndefined();
  }
});

test("a WebP needs a picture in it", () => {
  expect(logoType(webp())).toBeUndefined();
  expect(logoType(webp(vp8x(9, 9)))).toBeUndefined();
  expect(logoType(webp(["VP8 ", 10, []]))).toBeUndefined();
  const cut = webp(vp8(9, 9));
  new DataView(cut).setUint32(16, 99, true); // says it is longer than the file
  expect(logoType(cut)).toBeUndefined();
});

test("one click approves all gestures of a payment, once", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  await refuses(approve(DB, admin, id), "changed"); // not paid yet
  await pay(mollieId);
  mail.subjects();
  const done = await Promise.allSettled([
    approve(DB, admin, id),
    approve(DB, admin, id),
    reject(DB, admin, id, "Nee"),
  ]);
  expect(done.filter((d) => d.status === "fulfilled")).toHaveLength(1);
  expect(await statesOf(id)).toEqual({ aap: "approved", eten: "approved" });
  const starts = await DB.prepare(
    "SELECT count(DISTINCT starts_at) AS n FROM sponsorship",
  ).first("n");
  expect(starts).toBe(1);
  expect(mail.texts()).toContain("Aap, Eten");
  expect(mail.subjects()).toEqual([
    "jan@example.com: Je sponsoring staat online",
  ]);
  expect(await actionsOn(id)).toEqual(["sponsorship.approve"]);
  expect((await getLog(DB))[0]).toMatchObject({
    who: "Ann",
    target: "Bakkerij Jan",
  });
});

test("one gesture that nobody can see: approve nothing", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  await pay(mollieId);
  await DB.exec("UPDATE gesture SET published = 0 WHERE slug = 'aap'");
  await refuses(approve(DB, admin, id), "not_published");
  expect(await statesOf(id)).toEqual({ aap: "review", eten: "review" });
  await DB.exec("UPDATE gesture SET published = 1 WHERE slug = 'aap'");
  await approve(DB, admin, id);
});

test("rejecting frees all gestures and gives back their price", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  await pay(mollieId);
  mail.subjects();
  await reject(DB, admin, id, "Geen <b>reclame</b>");
  expect(mail.texts()).toContain("Geen <b>reclame</b>");
  expect(mail.texts()).toContain("Aap, Eten");
  expect(mail.texts()).toContain("€\u00a0100,00");
  expect(mail.subjects()).toEqual(
    [
      `${admin}@example.com: Terugbetaling nodig: €\u00a0100,00`,
      "jan@example.com: Je sponsoring gaat niet door",
    ].sort(),
  );
  expect(await actionsOn(id)).toEqual(["sponsorship.reject"]);
  await refuses(reject(DB, admin, id, "Nee"), "changed");
  await checkout(["aap", "eten"]);
});

/** Paid late, and "aap" is taken. So 50 euro must go back, and two are in review. */
async function partlyTaken() {
  const { id, mollieId } = await checkout(["aap", "eten", "mama"]);
  await pay(mollieId, { status: "expired" });
  await checkout(["aap"]);
  await pay(mollieId);
  expect(await paymentOf(id)).toMatchObject({ refund_cents: 5000 });
  return id;
}

test("rejecting adds to money that must go back already", async () => {
  const id = await partlyTaken();
  mail.subjects();
  await reject(DB, admin, id, "Nee");
  expect(mail.texts()).toContain("We betalen je €\u00a0100,00 terug"); // for these two
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 15000,
  });
  // What the admin saw is no longer right.
  await refuses(markRefunded(DB, admin, id, 5000), "changed");
  await markRefunded(DB, admin, id, 15000);
  await refuses(markRefunded(DB, admin, id, 15000), "changed");
});

test("after a refund only the new part is still to do", async () => {
  const id = await partlyTaken();
  await markRefunded(DB, admin, id, 5000);
  await reject(DB, admin, id, "Nee");
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 10000,
  });
});

test("rejecting after a chargeback gives nothing back", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId);
  await pay(mollieId, back.chargedBack(5000));
  mail.subjects();
  await reject(DB, admin, id, "Nee");
  expect(mail.texts()).not.toContain("terug");
  expect(mail.subjects()).toEqual([
    "jan@example.com: Je sponsoring gaat niet door",
  ]);
  expect(await statesOf(id)).toEqual({ aap: "ended rejected" });
  expect(await paymentOf(id)).toMatchObject({
    status: "refunded",
    refund_cents: 0,
  });
});

test("an old sponsorship without a payment goes one at a time", async () => {
  await DB.exec(
    `INSERT INTO sponsorship (id, gesture_id, display_name, status, starts_at, ends_at)
    SELECT 'old-' || slug, id, 'Oud', 'approved', 1, 9e15 FROM gesture WHERE slug IN ('aap', 'eten')`.replaceAll(
      "\n",
      " ",
    ),
  );
  const seen = async () =>
    Object.fromEntries(
      (await findSponsorships(DB, "nl")).map(({ sponsorship }) => [
        sponsorship.id,
        `${sponsorship.displayName} ${sponsorship.status}`,
      ]),
    );
  await fixSponsorship(env, admin, "old-aap", { name: "Jan", dropLogo: false });
  expect(await seen()).toEqual({
    "old-aap": "Jan approved",
    "old-eten": "Oud approved",
  });
  await stop(DB, admin, "old-aap");
  expect(await seen()).toEqual({
    "old-aap": "Jan ended",
    "old-eten": "Oud approved",
  });
  expect(await actionsOn("old-aap")).toEqual([
    "sponsorship.update",
    "sponsorship.stop",
  ]);
});

test("marks a failed payment as paid by hand", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, { status: "failed" });
  await markPaid(DB, admin, id);
  expect(await statesOf(id)).toEqual({ aap: "review" });
  await refuses(markPaid(DB, admin, id), "changed");
  expect(await actionsOn(id)).toEqual(["payment.paid"]);
});

test("fixes the name and the logo of all gestures", async () => {
  const { id } = await checkout(["aap", "eten"], { logo: png() });
  const { logo } = await sponsorshipOf(id);
  await fixSponsorship(env, admin, id, { name: "Jan", dropLogo: false });
  expect(await sponsorshipOf(id)).toMatchObject({ display_name: "Jan", logo });
  await fixSponsorship(env, admin, id, {
    name: "Jan",
    file: png(50),
    dropLogo: false,
  });
  expect((await sponsorshipOf(id)).logo).not.toBe(logo);
  await fixSponsorship(env, admin, id, { name: "Jan", dropLogo: true });
  const { results } = await DB.prepare(
    "SELECT display_name AS name, logo FROM sponsorship",
  ).all();
  expect(results).toEqual(Array(2).fill({ name: "Jan", logo: null }));
  expect(await actionsOn(id)).toHaveLength(3);
});

test("reads the form of an admin", async () => {
  const form = new FormData();
  form.set("name", " Jan ");
  // What a browser sends for an empty file field comes here as text.
  form.set("logo", "");
  const read = { name: "Jan", file: undefined, dropLogo: false };
  expect(readFixForm(form)).toEqual(read);
  form.set("logo", new File([], ""));
  expect(readFixForm(form)).toEqual(read);
  form.set("logo", png());
  form.set("dropLogo", "on");
  const { file, dropLogo } = readFixForm(form);
  expect([file?.size, dropLogo]).toEqual([45, true]);
  form.set("name", "  ");
  expect(() => readFixForm(form)).toThrow("bad_form");
  await refuses(reject(DB, admin, "x", "  "), "bad_form");
});

test("an admin sees what to check first, then refunds", async () => {
  const live = await checkout(["mama"]);
  await pay(live.mollieId);
  await approve(DB, admin, live.id);
  const wrong = await checkout(["eten"]);
  await pay(wrong.mollieId, { amount: { currency: "USD", value: "50.00" } });
  const paid = await checkout(["aap"]);
  await pay(paid.mollieId);
  const rows = await findSponsorships(DB, "en");
  expect(rows.map(({ gesture }) => gesture.name)).toEqual([
    "Monkey",
    "Eten",
    "Mama",
  ]);
});

test("a gesture that ever had a sponsor cannot be deleted", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, { status: "expired" });
  const gestureId = await DB.prepare(
    "SELECT id FROM gesture WHERE slug = 'aap'",
  ).first<string>("id");
  await refuses(deleteGesture(DB, admin, String(gestureId)), "was_sponsored");
  expect(await statesOf(id)).toEqual({ aap: "ended unpaid" });
  expect(await actionsOn(String(gestureId))).toEqual([]);
});

test("payments and sponsorships stay when an account is deleted", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId);
  const email = "jan@example.com";
  await DB.prepare(
    "INSERT INTO user (id, name, email, created_at, updated_at) VALUES ('jan', '', ?1, 0, 0)",
  )
    .bind(email)
    .run();
  const user: User = { id: "jan", email, name: "", locale: "nl", role: "user" };
  await deleteAccount(user);
  expect(await paymentOf(id)).toMatchObject({ status: "paid", email });
  expect(await statesOf(id)).toEqual({ aap: "review" });
});

test("the night job deletes what is old and not used", async () => {
  const { id } = await checkout(["aap"], { logo: png() });
  const { logo } = await sponsorshipOf(id);
  await FILES.put("logos/unused", "x");
  await FILES.put("drawings/unused", "x");
  await FILES.put("drawings/used", "x");
  await FILES.put("other/unused", "x");
  await DB.exec(
    "INSERT INTO teacher_note (gesture_id, drawing_2, updated_at) SELECT id, 'drawings/used', 0 FROM gesture WHERE slug = 'aap'",
  );
  const now = Date.now();
  await DB.prepare(
    `INSERT INTO log (id, action, created_at) VALUES ('old', 'x', ?1), ('new', 'x', ?2)`,
  )
    .bind(now - 3 * year, now - 3 * year + 2 * day)
    .run();
  const keys = async () =>
    (await FILES.list()).objects.map(({ key }) => key).sort();
  const before = await keys();
  await cleanUp(env);
  expect(await keys()).toEqual(before); // nothing here is a day old

  vi.spyOn(Date, "now").mockReturnValue(now + day + 60_000);
  await cleanUp(env);
  expect(await keys()).toEqual(
    ["drawings/used", String(logo), "other/unused"].sort(),
  );
  const { results } = await DB.prepare("SELECT id FROM log").all();
  expect(results).toEqual([{ id: "new" }]);
  const codes = await DB.prepare("SELECT count(*) AS n FROM verification");
  expect(await codes.first("n")).toBe(0); // the count of checkouts
});
