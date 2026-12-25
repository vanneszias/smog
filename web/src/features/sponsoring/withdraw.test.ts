import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getLog } from "../admin/log";
import { actionsOn, makeUser, refuses } from "../admin/test-admin";
import { cleanUp } from "../cleanup";
import { daysBetween, formatDateTime } from "./format";
import { endAndRenew } from "./jobs";
import { isPaymentKey, paymentUrl } from "./payment-links";
import { startRenewal } from "./renew";
import { approve, markPaid, reject, stop } from "./review";
import { day } from "./rules";
import {
  back,
  catchMail,
  checkout,
  clearSponsoring,
  mollie,
  pay,
  paymentOf,
  sponsorshipOf,
  startMollie,
  statesOf,
  webhook,
} from "./test-mollie";
import {
  closeWithdrawal,
  findOpenWithdrawals,
  getWithdrawal,
  linkWithdrawal,
  refundWithdrawal,
  sendWithdrawal,
} from "./withdraw";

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

const jan = { name: "Jan Peeters", email: "jan@example.com" };
const linkOf = (id: string, purpose: "renew" | "withdraw" = "withdraw") => ({
  id,
  key: new URL(paymentUrl(purpose, id)).searchParams.get("key") ?? "",
});
const withdraw = (id: string, more = {}) =>
  sendWithdrawal(DB, { ...jan, link: linkOf(id), ...more }, "nl", "1.2.3.4");
const type = (more = {}, ip = "1.2.3.4") =>
  sendWithdrawal(DB, { ...jan, about: "Aap", ...more }, "nl", ip);
const open = async () => (await findOpenWithdrawals(DB, "nl")).open;

async function makePaid(slugs = ["aap"], more?: Record<string, string>) {
  const made = await checkout(slugs, more);
  await pay(made.mollieId);
  mail.subjects();
  return made;
}
async function makeLive(slugs = ["aap"]) {
  const made = await makePaid(slugs);
  await approve(DB, admin, made.id);
  mail.subjects();
  return made;
}
async function renew(id: string) {
  const url = await startRenewal(
    DB,
    id,
    linkOf(id, "renew").key,
    "https://smog.example",
  );
  const mollieId = url.split("/").at(-1) ?? "";
  const paymentId = await DB.prepare(
    "SELECT id FROM payment WHERE mollie_id = ?1",
  )
    .bind(mollieId)
    .first<string>("id");
  return { mollieId, id: String(paymentId) };
}

test("the email after paying says how to withdraw, also after a renewal", async () => {
  const live = await checkout(["aap"]);
  await pay(live.mollieId);
  const expectAll = (id: string) => {
    const texts = mail.texts();
    for (const part of [
      "14 dagen na de dag van je betaling",
      "Hier de overeenkomst herroepen",
      paymentUrl("withdraw", id),
      "SMOG & CO vzw, Arthur Goemaerelei 66, 2018 Antwerpen",
      "info@smog.vlaanderen",
      "/terms",
      "binnen 14 dagen na je bericht",
    ]) {
      expect(texts).toContain(part);
    }
  };
  expectAll(live.id);
  await approve(DB, admin, live.id);
  const next = await renew(live.id);
  mail.subjects();
  await pay(next.mollieId);
  expectAll(next.id);
});

test("a link only works for its own payment and its own use", async () => {
  const { id } = await makePaid();
  const other = await makePaid(["eten"]);
  expect(await getWithdrawal(DB, linkOf(id), "nl")).toMatchObject({
    ...jan,
    gestures: "Aap",
  });
  const wrong = [
    { id, key: linkOf(other.id).key },
    { id, key: linkOf(id, "renew").key },
    { id, key: "" },
    { id: "nope", key: linkOf(id).key },
    linkOf("nope"),
  ];
  for (const link of wrong) {
    expect(await getWithdrawal(DB, link, "nl")).toBeNull();
    await refuses(withdraw(id, { link }), "not_found");
  }
  expect(isPaymentKey("renew", id, linkOf(id).key)).toBe(false);
  expect(await open()).toEqual([]);
  expect(mail.subjects()).toEqual([]);

  const unpaid = await checkout(["mama"]);
  expect(await getWithdrawal(DB, linkOf(unpaid.id), "nl")).toBeNull();
});

test("with the link: one row and one notice, also when sent twice", async () => {
  const { id } = await makePaid(["aap", "eten"]);
  await Promise.all([withdraw(id), withdraw(id)]);
  expect(mail.texts()).toContain("sponsoring van Aap, Eten, betaald op");
  expect(mail.texts()).toMatch(/We kregen je herroeping op .+ \d\d:\d\d/);
  expect(mail.subjects()).toEqual(
    [
      `${admin}@example.com: Herroeping van Jan Peeters`,
      "jan@example.com: We kregen je herroeping",
      "jan@example.com: We kregen je herroeping",
    ].sort(),
  );
  clock += day;
  expect(await withdraw(id)).toEqual({ sentAt: start, mail: "sent" });
  expect(mail.subjects()).toEqual(["jan@example.com: We kregen je herroeping"]);
  expect(await open()).toMatchObject([{ paymentId: id, ...jan, about: null }]);

  // Nothing stops by itself.
  expect(await statesOf(id)).toEqual({ aap: "review", eten: "review" });
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });

  // They made a mistake in the address, and still need their proof.
  await withdraw(id, { email: "jan2@example.com" });
  expect(mail.subjects()).toContain(
    "jan2@example.com: We kregen je herroeping",
  );
});

test("without the link the answer never tells what we know", async () => {
  await makePaid();
  const known = await type();
  const texts = mail.texts();
  mail.subjects();
  const unknown = await type({ email: "an@example.com" });
  expect(unknown).toEqual(known);
  expect(mail.texts()).toBe(texts.replaceAll("jan@", "an@"));
  expect(await open()).toMatchObject([
    { paymentId: null, about: "Aap", rows: [] },
    { paymentId: null, about: "Aap", rows: [] },
  ]);
});

test("refuses a wrong form", async () => {
  for (const more of [
    { name: " " },
    { name: "a\nb" },
    { email: "jan" },
    { about: "" },
    { about: undefined },
    { about: "a".repeat(301) },
    { about: "a\nhttps://example.com" },
  ]) {
    await refuses(type(more), "bad_form");
  }
  expect(await open()).toEqual([]);
  expect(mail.subjects()).toEqual([]);
});

test("what someone typed is text in the email, never HTML or a link", async () => {
  const sent: { html: string }[] = [];
  const email = await import("../../email");
  vi.spyOn(email, "sendEmail").mockImplementation(async (mail) => {
    sent.push(mail);
  });
  await type({ name: "<b>Jan</b>", about: "<img src=x>" });
  expect(sent).toHaveLength(2);
  for (const { html } of sent) {
    expect(html).toContain("&lt;b&gt;Jan&lt;/b&gt;");
    expect(html).not.toMatch(/<b>|<img|href="https:\/\/x/);
  }
});

test("limits: 3 emails a day to a typed address, 10 withdrawals from one network", async () => {
  for (let i = 0; i < 3; i++) await type({}, `10.0.0.${i}`);
  mail.subjects();
  // Nobody can take the right of someone else that way: it counts, without an email.
  expect((await type({}, "10.0.0.9")).mail).toBe("none");
  expect(mail.subjects()).toEqual([
    `${admin}@example.com: Herroeping van Jan Peeters`,
  ]);
  expect(await open()).toHaveLength(4);
  const { id } = await makePaid();
  expect((await withdraw(id)).mail).toBe("sent");

  await DB.exec("DELETE FROM verification");
  for (let i = 0; i < 10; i++) await type({ email: `a${i}@example.com` });
  await refuses(type({ email: "b@example.com" }), "too_many_withdrawals");
  expect((await type({ email: "b@example.com" }, "5.6.7.8")).mail).toBe("sent");

  await DB.exec("DELETE FROM verification");
  mail.subjects();
  for (let i = 0; i < 5; i++)
    await withdraw(id, { email: `c${i}@example.com` });
  await refuses(
    withdraw(id, { email: "c@example.com" }),
    "too_many_withdrawals",
  );
});

test("no confirmation went out: the page says so, and we still have it", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {
    throw new Error("no email today");
  });
  expect((await type()).mail).toBe("failed");
  expect(await open()).toHaveLength(1);
});

test("the confirmation failed: sending it again mails the first time", async () => {
  const { id } = await makePaid();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {
    throw new Error("no email today");
  });
  expect((await withdraw(id)).mail).toBe("failed");
  mail = catchMail();
  mail.subjects();
  clock += day;
  expect(await withdraw(id)).toEqual({ sentAt: start, mail: "sent" });
  expect(mail.texts()).toContain(formatDateTime(start, "nl"));
  expect(mail.subjects()).toEqual(["jan@example.com: We kregen je herroeping"]);
  expect(await open()).toHaveLength(1);
});

test("a typed one cannot carry a link", async () => {
  for (const more of [
    { name: "https://x.example" },
    { name: "WWW.x.example" },
    { about: "kijk op HTTP://x.example" },
    { about: "www.x.example" },
  ]) {
    await refuses(type(more), "no_links");
  }
  expect(await open()).toEqual([]);
  expect(mail.subjects()).toEqual([]);
});

test("closed without a refund: the same link makes a new one", async () => {
  const { id } = await makePaid();
  await withdraw(id);
  await closeWithdrawal(DB, admin, String((await open())[0]?.id));
  mail.subjects();
  clock += day;
  expect((await withdraw(id)).sentAt).toBe(clock);
  expect(mail.subjects()).toHaveLength(2); // the person and the admin
  expect(await open()).toHaveLength(1);

  await refundWithdrawal(DB, admin, id);
  mail.subjects();
  const sentAt = clock;
  clock += day;
  expect((await withdraw(id)).sentAt).toBe(sentAt); // that one is done
  expect(mail.subjects()).toHaveLength(1);
  expect(await open()).toEqual([]);
});

test("many without a payment do not hide one with a payment", async () => {
  await DB.prepare(
    `INSERT INTO withdrawal (id, name, email, about, created_at)
    SELECT 'junk-' || value, 'x', 'x@example.com', 'x', value FROM json_each(?1)`,
  )
    .bind(JSON.stringify([...Array(120).keys()]))
    .run();
  const { id } = await makePaid();
  await withdraw(id);
  const found = await findOpenWithdrawals(DB, "nl");
  expect(found.open[0]).toMatchObject({ paymentId: id });
  expect([found.open.length, found.total]).toEqual([100, 121]);
  await DB.exec("DELETE FROM withdrawal");
  expect(await findOpenWithdrawals(DB, "nl")).toEqual({ open: [], total: 0 });
});

test("an imported, rejected one: we do not know, so an admin looks in Mollie", async () => {
  const { id } = await makePaid(["aap", "eten"]);
  await DB.exec(
    "UPDATE sponsorship SET status = 'ended', end_reason = 'rejected'",
  );
  await withdraw(id);
  const before = await paymentOf(id);
  await refuses(refundWithdrawal(DB, admin, id), "look_in_mollie");
  expect(await paymentOf(id)).toEqual(before);
  expect(await actionsOn(id)).toEqual([]);

  // Also when only a part was rejected: then nothing happens halfway.
  await DB.exec(
    "UPDATE sponsorship SET status = 'review', end_reason = NULL WHERE gesture_id = (SELECT id FROM gesture WHERE slug = 'aap')",
  );
  await refuses(refundWithdrawal(DB, admin, id), "look_in_mollie");
  expect(await statesOf(id)).toEqual({ aap: "review", eten: "ended rejected" });

  const [found] = await open();
  await closeWithdrawal(DB, admin, String(found?.id));
  expect(await open()).toEqual([]);
});

test("a running sponsorship stops, and all money must go back, once", async () => {
  const { id, mollieId } = await makeLive(["aap", "eten"]);
  await withdraw(id);
  mail.subjects();
  const done = await Promise.allSettled([
    refundWithdrawal(DB, admin, id),
    refundWithdrawal(DB, admin, id),
  ]);
  expect(done.map((d) => d.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(await statesOf(id)).toEqual({
    aap: "ended cancelled",
    eten: "ended cancelled",
  });
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 10000,
  });
  expect(mail.subjects()).toEqual([
    `${admin}@example.com: Terugbetaling nodig: €\u00a0100,00`,
  ]);
  expect((await actionsOn(id)).at(-1)).toBe("withdrawal.refund");
  expect((await actionsOn(id)).filter((a) => /withdr/.test(a))).toHaveLength(1);
  expect(await open()).toEqual([]);
  await checkout(["aap", "eten"]); // free again

  await pay(mollieId, back.refunded(10000));
  expect(await paymentOf(id)).toMatchObject({
    status: "refunded",
    refund_cents: 0,
  });

  // A second one of the same payment never pays twice.
  await type();
  const [again] = await open();
  await linkWithdrawal(DB, admin, String(again?.id), id);
  await refundWithdrawal(DB, admin, id);
  expect(await paymentOf(id)).toMatchObject({ owed_cents: 10000 });
  expect(await open()).toEqual([]);
});

test("also before an admin approved it", async () => {
  const { id } = await makePaid();
  await withdraw(id);
  await refundWithdrawal(DB, admin, id);
  expect(await statesOf(id)).toEqual({ aap: "ended cancelled" });
  expect(await paymentOf(id)).toMatchObject({ refund_cents: 5000 });
  await refuses(approve(DB, admin, id), "changed");
  await refuses(reject(DB, admin, id, "Nee"), "changed");
  expect(await paymentOf(id)).toMatchObject({ refund_cents: 5000 });
});

test("part went back already: only the rest", async () => {
  const { id, mollieId } = await makeLive(["aap", "eten"]);
  await pay(mollieId, back.refunded(2000));
  await withdraw(id);
  await refundWithdrawal(DB, admin, id);
  expect(await paymentOf(id)).toMatchObject({
    owed_cents: 10000,
    refund_cents: 8000,
  });
});

test("what was owed already does not count twice", async () => {
  // Paid late, and "aap" is taken.
  const late = await checkout(["aap", "eten"]);
  await pay(late.mollieId, { status: "expired" });
  await checkout(["aap"]);
  await pay(late.mollieId);
  await withdraw(late.id);
  await refundWithdrawal(DB, admin, late.id);
  expect(await paymentOf(late.id)).toMatchObject({ owed_cents: 10000 });

  const rejected = await makePaid(["mama"]);
  await reject(DB, admin, rejected.id, "Nee");
  await withdraw(rejected.id);
  await refundWithdrawal(DB, admin, rejected.id);
  expect(await paymentOf(rejected.id)).toMatchObject({ owed_cents: 5000 });
});

test("stopped by an admin before: that year is paid back now", async () => {
  const { id } = await makeLive();
  await stop(DB, admin, id);
  expect(await paymentOf(id)).toMatchObject({ refund_cents: 0 });
  await withdraw(id);
  await refundWithdrawal(DB, admin, id);
  expect(await paymentOf(id)).toMatchObject({ refund_cents: 5000 });
});

test("paid by hand and in Mollie: both go back, and no more", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await markPaid(DB, admin, id);
  await pay(mollieId);
  expect(await paymentOf(id)).toMatchObject({ owed_cents: 5000 });
  await withdraw(id);
  await refundWithdrawal(DB, admin, id);
  expect(await paymentOf(id)).toMatchObject({ owed_cents: 10000 });
});

test("after a chargeback only what the bank left goes back", async () => {
  const { id, mollieId } = await makeLive();
  await pay(mollieId, back.chargedBack(5000));
  await withdraw(id);
  mail.subjects();
  await refundWithdrawal(DB, admin, id);
  expect(await paymentOf(id)).toMatchObject({
    status: "refunded",
    refund_cents: 0,
  });
  expect(mail.subjects()).toEqual([]);
  await pay(mollieId, back.chargedBack(0)); // the bank changed its mind
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
});

test("Mollie does not work: it stops, and the money stays to do until it is back", async () => {
  const { id, mollieId } = await makeLive();
  await withdraw(id);
  vi.spyOn(console, "error").mockImplementation(() => {});
  mollie.isDown = true;
  await refundWithdrawal(DB, admin, id);
  expect((await webhook(mollieId)).status).toBe(503);
  const waits = { status: "refund_needed", refund_cents: 5000 };
  expect(await paymentOf(id)).toMatchObject(waits);
  expect(await statesOf(id)).toEqual({ aap: "ended cancelled" });

  mollie.isDown = false;
  await webhook(mollieId); // the refund did not go through
  expect(await paymentOf(id)).toMatchObject(waits);
  await pay(mollieId, back.refunded(5000));
  expect(await paymentOf(id)).toMatchObject({ status: "refunded" });
});

test("withdrawing a renewal that waits leaves the running year alone", async () => {
  const live = await makeLive();
  const next = await renew(live.id);
  await pay(next.mollieId);
  await withdraw(next.id);
  await refundWithdrawal(DB, admin, next.id);
  expect(await statesOf(live.id)).toEqual({ aap: "approved" });
  expect(await paymentOf(live.id)).toMatchObject({ owed_cents: 0 });
  expect(await statesOf(next.id)).toEqual({ aap: "ended cancelled" });
  expect(await paymentOf(next.id)).toMatchObject({ refund_cents: 5000 });
});

test("withdrawing the first year also gives back a paid renewal", async () => {
  const live = await makeLive();
  const next = await renew(live.id);
  await pay(next.mollieId);
  await withdraw(live.id);
  await refundWithdrawal(DB, admin, live.id);
  for (const { id } of [live, next]) {
    expect(await statesOf(id)).toEqual({ aap: "ended cancelled" });
    expect(await paymentOf(id)).toMatchObject({ refund_cents: 5000 });
  }
});

test("a renewal that started already is paid back too", async () => {
  const live = await makeLive();
  const { ends_at } = await sponsorshipOf(live.id);
  clock = ends_at - day;
  const next = await renew(live.id);
  await pay(next.mollieId);
  clock = ends_at + 1;
  await endAndRenew(DB);
  await withdraw(next.id);
  await refundWithdrawal(DB, admin, next.id);
  expect(await statesOf(next.id)).toEqual({ aap: "ended cancelled" });
  expect(await paymentOf(next.id)).toMatchObject({ refund_cents: 5000 });
  expect(await paymentOf(live.id)).toMatchObject({ owed_cents: 0 });
});

test("closing it changes nothing about the sponsorship", async () => {
  const { id } = await makeLive();
  await withdraw(id);
  const [found] = await open();
  const withdrawalId = String(found?.id);
  await closeWithdrawal(DB, admin, withdrawalId);
  await refuses(closeWithdrawal(DB, admin, withdrawalId), "changed");
  await refuses(refundWithdrawal(DB, admin, id), "changed"); // not open any more
  expect(await statesOf(id)).toEqual({ aap: "approved" });
  expect(await paymentOf(id)).toMatchObject({ status: "paid", owed_cents: 0 });
  expect(await actionsOn(withdrawalId)).toEqual(["withdrawal.close"]);
  expect((await getLog(DB))[0]).toMatchObject({ target: "Jan Peeters" });
});

test("an admin finds the payment, and it must be a paid one", async () => {
  const { id } = await makeLive();
  const unpaid = await checkout(["eten"]);
  await type();
  const withdrawalId = String((await open())[0]?.id);
  await refuses(refundWithdrawal(DB, admin, id), "changed"); // not picked yet
  for (const wrong of [unpaid.id, "nope"]) {
    await refuses(linkWithdrawal(DB, admin, withdrawalId, wrong), "changed");
  }
  await linkWithdrawal(DB, admin, withdrawalId, id);
  expect((await open())[0]?.rows[0]?.payment?.id).toBe(id);
  await refundWithdrawal(DB, admin, id);
  expect(await paymentOf(id)).toMatchObject({ refund_cents: 5000 });

  // One from the link stays with its own payment.
  const other = await makePaid(["mama"]);
  await withdraw(other.id);
  const linked = String((await open())[0]?.id);
  await refuses(linkWithdrawal(DB, admin, linked, id), "changed");
});

test("the 14 days count from the day after paying, in Belgium", () => {
  const paid = Date.parse("2026-03-20T22:30:00Z"); // 23:30 in Belgium
  expect(daysBetween(paid, Date.parse("2026-03-20T22:59:00Z"))).toBe(0);
  expect(daysBetween(paid, Date.parse("2026-03-20T23:00:00Z"))).toBe(1);
  // Summer time started in between.
  expect(daysBetween(paid, Date.parse("2026-04-03T21:59:00Z"))).toBe(14);
  expect(daysBetween(paid, Date.parse("2026-04-03T22:00:00Z"))).toBe(15);
});

test("the night job: one without a payment goes 30 days after it was handled", async () => {
  const { id } = await makePaid();
  await withdraw(id);
  await type({ name: "Handled" });
  await type({ name: "Waits" });
  for (const row of await open()) {
    if (row.name !== "Waits") await closeWithdrawal(DB, admin, row.id);
  }
  const names = async () =>
    (
      await DB.prepare("SELECT name FROM withdrawal ORDER BY name").all()
    ).results.map((row) => row.name);
  clock += 30 * day;
  await cleanUp(env);
  expect(await names()).toEqual(["Handled", "Jan Peeters", "Waits"]);
  clock += 1;
  await cleanUp(env);
  expect(await names()).toEqual(["Jan Peeters", "Waits"]);
});
