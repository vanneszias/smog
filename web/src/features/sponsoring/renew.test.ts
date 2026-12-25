import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { actionsOn, makeUser } from "../admin/test-admin";
import { endAndRenew, finishOldPayments, sendReminders } from "./jobs";
import { getLogo } from "./logo";
import { isPaymentKey, paymentUrl } from "./payment-links";
import { getRenewal, startRenewal } from "./renew";
import { approve, fixSponsorship, stop } from "./review";
import { day, year } from "./rules";
import { getSponsors } from "./shown";
import {
  back,
  catchMail,
  change,
  checkout,
  clearSponsoring,
  mollie,
  pay,
  paymentOf,
  png,
  sponsorshipOf,
  startMollie,
  statesOf,
  webhook,
} from "./test-mollie";

const { DB } = env;
const start = Date.now();
let clock = start;
let admin: string;
let mail: ReturnType<typeof catchMail>;

beforeEach(async () => {
  clock = start;
  vi.spyOn(Date, "now").mockImplementation(() => clock);
  await clearSponsoring();
  startMollie();
  mail = catchMail();
  admin = await makeUser("admin");
});
afterEach(() => vi.restoreAllMocks());

/** The id is that of the payment. */
async function makeLive(slugs = ["aap"], more?: Record<string, string | File>) {
  const { id, mollieId } = await checkout(slugs, more);
  await pay(mollieId);
  await approve(DB, admin, id);
  mail.subjects();
  return { ...(await sponsorshipOf(id)), id, mollieId };
}

const setPublished = (slug: string, published: number) =>
  DB.prepare("UPDATE gesture SET published = ?2 WHERE slug = ?1")
    .bind(slug, published)
    .run();

const keyOf = (id: string) =>
  new URL(paymentUrl("renew", id)).searchParams.get("key") ?? "";

async function renew(id: string) {
  const url = await startRenewal(DB, id, keyOf(id), "https://smog.example");
  const mollieId = url.split("/").at(-1) ?? "";
  const paymentId = await DB.prepare(
    "SELECT id FROM payment WHERE mollie_id = ?1",
  )
    .bind(mollieId)
    .first<string>("id");
  return { mollieId, paymentId: String(paymentId) };
}

test("approval starts a year of 365 days", async () => {
  const live = await makeLive();
  expect(live).toMatchObject({
    status: "approved",
    slot: "current",
    starts_at: start,
    ends_at: start + 365 * day,
  });
});

test("the link needs our signature for this very payment", async () => {
  const { id } = await makeLive();
  const other = await makeLive(["eten"]);
  expect(isPaymentKey("renew", id, keyOf(id))).toBe(true);
  for (const key of ["", "é", keyOf(other.id), `${keyOf(id)}0`]) {
    expect(isPaymentKey("renew", id, key)).toBe(false);
    await expect(getRenewal(DB, id, key, "nl")).rejects.toThrow("not_found");
    await expect(startRenewal(DB, id, key, "")).rejects.toThrow("not_found");
  }
});

test("a renewal waits, and starts when the year ends", async () => {
  const live = await makeLive(["aap"], { logo: png() });
  clock = live.ends_at - 10 * day;
  expect(await getRenewal(DB, live.id, keyOf(live.id), "en")).toMatchObject({
    gestures: [{ gesture: "Monkey", endsAt: live.ends_at }],
    amountCents: 6000,
  });
  const next = await renew(live.id);
  expect(await paymentOf(next.paymentId)).toMatchObject({
    amount_cents: 6000,
    email: "jan@example.com",
  });
  await pay(next.mollieId);
  await webhook(next.mollieId);
  expect(await sponsorshipOf(next.paymentId)).toMatchObject({
    status: "approved",
    slot: "next",
    display_name: "Bakkerij Jan",
    logo: live.logo,
    starts_at: live.ends_at,
  });
  expect(mail.subjects()).toEqual([
    "jan@example.com: We kregen je betaling voor SMOG & Co",
  ]);
  expect(await getRenewal(DB, live.id, keyOf(live.id), "nl")).toMatchObject({
    gestures: [],
  });

  await endAndRenew(DB); // not yet
  expect(await sponsorshipOf(live.id)).toMatchObject({
    slot: "current",
  });

  clock = live.ends_at + 9 * 60 * 60_000; // the next midnight
  await Promise.all([endAndRenew(DB), endAndRenew(DB)]);
  expect(await statesOf(live.id)).toEqual({ aap: "ended expired" });
  expect(await sponsorshipOf(next.paymentId)).toMatchObject({
    status: "approved",
    slot: "current",
    starts_at: clock,
    ends_at: clock + year, // a full year, so the wait until midnight costs nothing
  });
  // The old link is dead now.
  expect(await getRenewal(DB, live.id, keyOf(live.id), "nl")).toBeNull();
  await expect(renew(live.id)).rejects.toThrow("changed");
});

test("without a renewal the gesture is free again", async () => {
  const live = await makeLive();
  clock = live.ends_at;
  await endAndRenew(DB);
  expect(await statesOf(live.id)).toEqual({ aap: "ended expired" });
  await checkout(["aap"]);
});

test("between the end and midnight a paid renewal shows already", async () => {
  const live = await makeLive(["aap", "eten"], { logo: png() });
  await setPublished("eten", 0);
  await pay((await renew(live.id)).mollieId);
  await setPublished("eten", 1);
  const shown = async () => [...(await getSponsors(DB)).values()];
  expect(await shown()).toHaveLength(2);
  const logo = String(live.logo).replace("logos/", "");
  clock = live.ends_at; // the job did not run yet
  expect(await shown()).toEqual([
    { name: "Bakkerij Jan", logoUrl: `/${live.logo}` },
  ]);
  await (await getLogo(env, logo, false)).arrayBuffer();
  await endAndRenew(DB);
  expect(await shown()).toHaveLength(1);
});

test("a late renewal never brings back a name or logo that an admin removed", async () => {
  const live = await makeLive(["aap"], { logo: png() });
  const next = await renew(live.id);
  await pay(next.mollieId, { status: "expired" });
  await fixSponsorship(env, admin, live.id, { name: "Jan", dropLogo: true });
  await pay(next.mollieId);
  expect(await sponsorshipOf(next.paymentId)).toMatchObject({
    status: "approved",
    display_name: "Jan",
    logo: null,
  });
});

test("the page shows the renewal that is still open, not a new one", async () => {
  const live = await makeLive(["aap", "eten"]);
  await setPublished("eten", 0);
  const next = await renew(live.id);
  await setPublished("eten", 1);
  const seen = async () => {
    const found = await getRenewal(DB, live.id, keyOf(live.id), "nl");
    return [found?.amountCents, found?.gestures.map((row) => row.gesture)];
  };
  expect(await seen()).toEqual([5000, ["Aap"]]);
  // Also when that gesture is hidden and another one could renew.
  await setPublished("aap", 0);
  expect(await seen()).toEqual([5000, ["Aap"]]);
  expect(await renew(live.id)).toEqual(next);
  await setPublished("aap", 1);
  await pay(next.mollieId);
  expect(await seen()).toEqual([5000, ["Eten"]]);
});

test("a late renewal of an ended sponsorship must go back", async () => {
  const live = await makeLive();
  clock = live.ends_at - 1;
  const next = await renew(live.id);
  clock = live.ends_at;
  await endAndRenew(DB);
  expect(await statesOf(next.paymentId)).toEqual({ aap: "ended unpaid" });
  // Someone else has it now. The late money must not renew their year.
  const other = await makeLive();
  await pay(next.mollieId);
  await webhook(next.mollieId);
  expect(await statesOf(next.paymentId)).toEqual({ aap: "ended unpaid" });
  expect(await paymentOf(next.paymentId)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
  expect(await sponsorshipOf(other.id)).toMatchObject({
    status: "approved",
    ends_at: other.ends_at,
  });
});

test("paid at the same moment as midnight: it starts, or the money goes back", async () => {
  const live = await makeLive();
  clock = live.ends_at - 1;
  const next = await renew(live.id);
  clock = live.ends_at;
  change(next.mollieId);
  await Promise.all([webhook(next.mollieId), endAndRenew(DB)]);
  await endAndRenew(DB);
  const payment = await paymentOf(next.paymentId);
  const { status } = await sponsorshipOf(next.paymentId);
  expect([payment?.status, status]).toEqual(
    payment?.status === "paid"
      ? ["paid", "approved"]
      : ["refund_needed", "ended"],
  );
});

test("a renewal paid late still counts while the year runs", async () => {
  const live = await makeLive();
  const next = await renew(live.id);
  await pay(next.mollieId, { status: "expired" });
  await pay(next.mollieId);
  expect(await sponsorshipOf(next.paymentId)).toMatchObject({
    status: "approved",
    slot: "next",
  });
});

test("back from Mollie without paying: the same payment goes on", async () => {
  const live = await makeLive();
  const first = await renew(live.id);
  expect(await renew(live.id)).toEqual(first);
  await pay(first.mollieId);
  await expect(renew(live.id)).rejects.toThrow("changed");
});

test("one renewal for all gestures that still run and are published", async () => {
  const live = await makeLive(["aap", "eten", "mama"]);
  await setPublished("mama", 0);
  const both = await getRenewal(DB, live.id, keyOf(live.id), "nl");
  expect(both?.gestures.map(({ gesture }) => gesture)).toEqual(["Aap", "Eten"]);
  expect(both?.amountCents).toBe(10000);
  // A double click: one payment at most.
  await Promise.allSettled([renew(live.id), renew(live.id)]);
  const next = await renew(live.id);
  const payments = await DB.prepare("SELECT count(*) AS n FROM payment");
  expect(await payments.first("n")).toBe(2);
  await pay(next.mollieId);
  expect(await statesOf(next.paymentId)).toEqual({
    aap: "approved",
    eten: "approved",
  });
  expect(await paymentOf(next.paymentId)).toMatchObject({
    status: "paid",
    amount_cents: 10000,
  });
  expect(mail.texts()).toContain("Je sponsoring van Aap, Eten loopt");
  expect(mail.subjects()).toHaveLength(1); // no invoice, so nothing for the admins

  // The third is back. The same link renews only that one.
  await setPublished("mama", 1);
  const last = await renew(live.id);
  expect(await statesOf(last.paymentId)).toEqual({ mama: "unpaid" });
  expect(await paymentOf(last.paymentId)).toMatchObject({ amount_cents: 5000 });
});

test("a late renewal gives back only the part that cannot go on", async () => {
  const live = await makeLive(["aap", "eten"]);
  // Old imported gestures of one payment can end on other days.
  await DB.prepare(
    `UPDATE sponsorship SET ends_at = ?1
    WHERE gesture_id = (SELECT id FROM gesture WHERE slug = 'aap')`,
  )
    .bind(live.ends_at - 5 * day)
    .run();
  const next = await renew(live.id);
  clock = live.ends_at - 4 * day;
  await endAndRenew(DB);
  await pay(next.mollieId);
  expect(await statesOf(next.paymentId)).toEqual({
    aap: "ended unpaid",
    eten: "approved",
  });
  expect(await paymentOf(next.paymentId)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
});

test("a paid renewal with an invoice: the admins hear it", async () => {
  const live = await makeLive(["aap", "eten"], {
    wantsInvoice: "on",
    invoiceName: "Jan bv",
    invoiceEmail: "facturen@example.com",
    vatNumber: "BE 0123.456.749",
  });
  const next = await renew(live.id);
  await pay(next.mollieId);
  await webhook(next.mollieId);
  const text = mail.texts();
  expect(text).toContain("€\u00a0100,00 om een jaar te verlengen: Aap, Eten");
  expect(text).toContain("facturen@example.com");
  expect(mail.subjects()).toEqual(
    [
      `${admin}@example.com: Factuur nodig voor Bakkerij Jan`,
      "jan@example.com: We kregen je betaling voor SMOG & Co",
    ].sort(),
  );
});

test("a fix also goes to the renewal that waits, not to others", async () => {
  const live = await makeLive();
  const other = await makeLive(["eten"]);
  const next = await renew(live.id);
  await fixSponsorship(env, admin, live.id, { name: "Jan", dropLogo: false });
  const nameOf = async (id: string) => (await sponsorshipOf(id)).display_name;
  expect(await nameOf(live.id)).toBe("Jan");
  expect(await nameOf(next.paymentId)).toBe("Jan");
  expect(await nameOf(other.id)).toBe("Bakkerij Jan");
});

test("stopping ends all gestures, and gives back only a paid renewal", async () => {
  const live = await makeLive(["aap", "eten"]);
  const other = await makeLive(["mama"]);
  await setPublished("eten", 0);
  const next = await renew(live.id);
  await setPublished("eten", 1);
  await pay(next.mollieId);
  await pay(live.mollieId, back.chargedBack(10000));
  mail.subjects();
  const done = await Promise.allSettled([
    stop(DB, admin, live.id),
    stop(DB, admin, live.id),
  ]);
  expect(done.map((d) => d.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(await statesOf(live.id)).toEqual({
    aap: "ended cancelled",
    eten: "ended cancelled",
  });
  expect(await statesOf(next.paymentId)).toEqual({ aap: "ended cancelled" });
  expect(await statesOf(other.id)).toEqual({ mama: "approved" });
  expect(await paymentOf(live.id)).toMatchObject({ status: "paid" });
  expect(await paymentOf(next.paymentId)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
  expect(mail.subjects()).toEqual([
    `${admin}@example.com: Terugbetaling nodig: €\u00a050,00`,
  ]);
  expect((await actionsOn(live.id)).at(-1)).toBe("sponsorship.stop");
  expect(await getRenewal(DB, live.id, keyOf(live.id), "nl")).toBeNull();
  await checkout(["aap"]); // free again
});

test("a renewal that is paid after a stop must go back", async () => {
  const live = await makeLive();
  const next = await renew(live.id);
  await stop(DB, admin, live.id);
  await pay(next.mollieId);
  expect(await statesOf(next.paymentId)).toEqual({ aap: "ended cancelled" });
  expect(await paymentOf(next.paymentId)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
});

test("one reminder for each payment, 30 days before the end", async () => {
  const live = await makeLive(["aap", "eten"]);
  clock = live.ends_at - 30 * day - 1;
  await sendReminders(DB);
  expect(mail.subjects()).toEqual([]);
  clock += 1;
  await Promise.all([sendReminders(DB), sendReminders(DB)]);
  expect(mail.texts()).toContain("Je sponsoring van Aap, Eten loopt tot");
  expect(mail.texts()).toContain(paymentUrl("renew", live.id));
  expect(mail.subjects()).toEqual([
    expect.stringMatching(/^jan@example.com: Je sponsoring stopt op /),
  ]);
  clock += day;
  await sendReminders(DB);
  expect(mail.subjects()).toEqual([]);
});

test("no reminder when a renewal waits, and again tomorrow when it failed", async () => {
  const live = await makeLive();
  const other = await makeLive(["eten"]);
  await pay((await renew(other.id)).mollieId);
  mail.subjects();
  clock = live.ends_at - day;
  vi.spyOn(console, "error").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {
    throw new Error("no email today");
  });
  await sendReminders(DB);
  expect(log).toHaveBeenCalledTimes(1);
  mail = catchMail();
  mail.subjects();
  await sendReminders(DB);
  expect(mail.subjects()).toHaveLength(1);
});

test("the hourly job asks Mollie, then settles or stops it", async () => {
  const paid = await checkout(["aap"]);
  const open = await checkout(["eten"]);
  const pending = await checkout(["mama"]);
  const unknown = await checkout(["appel"]);
  const lost = await checkout(["drinken"]); // we never knew its id
  change(paid.mollieId);
  change(pending.mollieId, { status: "pending" });
  mollie.payments.delete(unknown.mollieId);
  await DB.prepare("UPDATE payment SET mollie_id = NULL WHERE id = ?1")
    .bind(lost.id)
    .run();
  clock += day;
  await finishOldPayments(DB);
  expect(await statesOf(open.id)).toEqual({ eten: "unpaid" }); // not over 24 hours

  clock += 1;
  vi.spyOn(console, "error").mockImplementation(() => {});
  mollie.isDown = true;
  await finishOldPayments(DB);
  expect(await statesOf(paid.id)).toEqual({ aap: "unpaid" }); // we cannot know

  mollie.isDown = false;
  await finishOldPayments(DB);
  expect(await statesOf(paid.id)).toEqual({ aap: "review" });
  expect(await statesOf(open.id)).toEqual({ eten: "ended unpaid" });
  expect(mollie.payments.get(open.mollieId)?.status).toBe("canceled");
  expect(await statesOf(pending.id)).toEqual({ mama: "ended unpaid" });
  expect(await statesOf(unknown.id)).toEqual({ appel: "ended unpaid" });
  expect(await statesOf(lost.id)).toEqual({ drinken: "ended unpaid" });

  await pay(pending.mollieId); // the bank was slow
  expect(await statesOf(pending.id)).toEqual({ mama: "review" });
});
