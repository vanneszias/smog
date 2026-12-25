import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { actionsOn, makeUser } from "../admin/test-admin";
import { finishOldPayments } from "./jobs";
import { approve, markPaid, reject } from "./review";
import { settle } from "./settle";
import {
  back,
  catchMail,
  change,
  checkout,
  clearSponsoring,
  mollie,
  pay,
  paymentOf,
  startMollie,
  statesOf,
  webhook,
} from "./test-mollie";

const { DB } = env;
let admin: string;
let mail: ReturnType<typeof catchMail>;

beforeEach(async () => {
  await clearSponsoring();
  startMollie();
  mail = catchMail();
  admin = await makeUser("admin");
});
afterEach(() => vi.restoreAllMocks());

const toSponsor = "jan@example.com: We kregen je betaling voor SMOG & Co";
const toAdmin = (subject: string) => `${admin}@example.com: ${subject}`;
const newOne = () => toAdmin("Nieuwe sponsoring van Bakkerij Jan");
const refund = (euros: string) =>
  toAdmin(`Terugbetaling nodig: €\u00a0${euros}`);

test("paid in time: goes to review, once", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  expect((await pay(mollieId)).status).toBe(200);
  expect(await statesOf(id)).toEqual({ aap: "review", eten: "review" });
  const paid = await paymentOf(id);
  expect(paid).toMatchObject({ status: "paid", refund_cents: 0 });
  expect(mail.subjects()).toEqual([newOne(), toSponsor].sort());

  await webhook(mollieId);
  expect(await paymentOf(id)).toEqual(paid);
  expect(mail.subjects()).toEqual([]);
});

test("the same webhook ten times at once does everything once", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  change(mollieId);
  await Promise.all(Array.from({ length: 10 }, () => webhook(mollieId)));
  expect(await statesOf(id)).toEqual({ aap: "review" });
  expect(mail.subjects()).toEqual([newOne(), toSponsor].sort());
});

test.each(["failed", "canceled", "expired"])(
  "%s: the gesture is free again",
  async (status) => {
    const { id, mollieId } = await checkout(["aap"]);
    await pay(mollieId, { status });
    expect(await statesOf(id)).toEqual({ aap: "ended unpaid" });
    expect(await paymentOf(id)).toMatchObject({ status: "failed" });
    await checkout(["aap"]);
    expect(mail.subjects()).toEqual([]);
  },
);

test.each(["open", "pending", "authorized", "something new"])(
  "%s: nothing changes",
  async (status) => {
    const { id, mollieId } = await checkout(["aap"]);
    await pay(mollieId, { status });
    expect(await statesOf(id)).toEqual({ aap: "unpaid" });
    expect(await paymentOf(id)).toMatchObject({ status: "open" });
  },
);

test("a message that comes too late does not undo a payment", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId);
  await pay(mollieId, { status: "expired" });
  expect(await statesOf(id)).toEqual({ aap: "review" });
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });
});

test.each([
  ["too little", { amount: { currency: "EUR", value: "49.99" } }, 4999],
  ["too much", { amount: { currency: "EUR", value: "60.00" } }, 6000],
  ["not euro", { amount: { currency: "USD", value: "50.00" } }, 5000],
  ["partly paid back", back.refunded(2000), 3000],
])("%s: never goes on, and must go back", async (_, more, cents) => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, more);
  await webhook(mollieId);
  expect(await statesOf(id)).toEqual({ aap: "ended unpaid" });
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: cents,
  });
  expect(mail.subjects()).toHaveLength(2); // the sponsor and the admin, once
});

test.each([
  ["paid back", back.refunded(5000), 0],
  ["charged back", back.chargedBack(5000), 1],
])("already %s when we first see it: nothing to do", async (_, more, n) => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, more);
  await webhook(mollieId);
  expect(await statesOf(id)).toEqual({ aap: "ended unpaid" });
  expect(await paymentOf(id)).toMatchObject({
    status: "refunded",
    refund_cents: 0,
  });
  // Nobody promises money. Of a chargeback the admins hear once.
  expect(mail.subjects()).toEqual(
    Array(n).fill(toAdmin("De bank haalde geld terug: Jan Peeters")),
  );
});

test("partly charged back when we first see it: only the rest must go back", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, back.chargedBack(2000));
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 3000,
  });
});

test("paid late, all gestures still free: they come back", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  await pay(mollieId, { status: "expired" });
  await pay(mollieId);
  await webhook(mollieId);
  expect(await statesOf(id)).toEqual({ aap: "review", eten: "review" });
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });
  expect(mail.subjects()).toEqual([newOne(), toSponsor].sort());
});

test("paid late, some gestures taken: only their price goes back", async () => {
  const { id, mollieId } = await checkout(["aap", "eten", "mama"]);
  await pay(mollieId, { status: "expired" });
  const other = await checkout(["eten"]);
  await pay(mollieId);
  await webhook(mollieId);
  expect(await statesOf(id)).toEqual({
    aap: "review",
    eten: "ended unpaid",
    mama: "review",
  });
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
  expect(await statesOf(other.id)).toEqual({ eten: "unpaid" });
  expect(mail.subjects()).toEqual(
    [newOne(), refund("50,00"), toSponsor].sort(),
  );
});

test("two late payments for one gesture: one gets it, the other money back", async () => {
  const both = [await checkout(["aap"])];
  await pay(String(both[0]?.mollieId), { status: "expired" });
  both.push(await checkout(["aap"]));
  await pay(String(both[1]?.mollieId), { status: "expired" });
  for (const { mollieId } of both) change(mollieId);
  await Promise.all(both.map(({ mollieId }) => webhook(mollieId)));
  const states = await Promise.all(both.map(({ id }) => statesOf(id)));
  expect(states.map(({ aap }) => aap).sort()).toEqual([
    "ended unpaid",
    "review",
  ]);
  const payments = await Promise.all(both.map(({ id }) => paymentOf(id)));
  expect(payments.map((p) => p?.status).sort()).toEqual([
    "paid",
    "refund_needed",
  ]);
});

test("paid at the same moment as the hourly job stops it", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await DB.exec("UPDATE payment SET created_at = 0");
  // The job reads "open", and right after that the money comes.
  const open = structuredClone(mollie.payments.get(mollieId));
  change(mollieId);
  await Promise.all([
    settle(DB, { ...open, status: "expired" } as never),
    webhook(mollieId),
    finishOldPayments(DB),
  ]);
  expect(await statesOf(id)).toEqual({ aap: "review" });
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });
  expect(mail.subjects()).toEqual([newOne(), toSponsor].sort());
});

test("an admin marked it paid, then Mollie is paid too: all of it goes back", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await markPaid(DB, admin, id);
  expect(await statesOf(id)).toEqual({ aap: "review" });
  expect(await actionsOn(id)).toEqual(["payment.paid"]);
  expect(mollie.payments.get(mollieId)?.status).toBe("canceled");
  await webhook(mollieId); // Mollie tells us that it stopped
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });
  mail.subjects();

  change(mollieId);
  await Promise.all([webhook(mollieId), webhook(mollieId)]);
  expect(await statesOf(id)).toEqual({ aap: "review" });
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
  expect(mail.subjects()).toEqual([refund("50,00")]);

  // The refund itself also sends a webhook.
  await DB.exec("UPDATE payment SET status = 'refunded'");
  await pay(mollieId, back.refunded(5000));
  expect(await paymentOf(id)).toMatchObject({ status: "refunded" });
  expect(mail.subjects()).toEqual([]);
});

test("paid by hand, rejected, then Mollie is paid too: both go back", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await markPaid(DB, admin, id);
  await reject(DB, admin, id, "Nee");
  mail.subjects();
  await pay(mollieId);
  await webhook(mollieId);
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 10000,
  });
  expect(mail.subjects()).toEqual([refund("100,00")]);
});

test("marking as paid asks Mollie first, so one payment is not a double one", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  change(mollieId); // and its webhook got lost
  await markPaid(DB, admin, id);
  await webhook(mollieId);
  expect(await paymentOf(id)).toMatchObject({
    status: "paid",
    marked_paid_at: null,
  });
  expect(await actionsOn(id)).toEqual([]);

  const other = await checkout(["eten"]);
  mollie.isDown = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(markPaid(DB, admin, other.id)).rejects.toThrow("payment_failed");
  expect(await paymentOf(other.id)).toMatchObject({ status: "open" });
});

test("chargeback: the admins hear it once, and nothing else changes", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId);
  await approve(DB, admin, id);
  mail.subjects();
  change(mollieId, back.chargedBack(5000));
  await Promise.all([webhook(mollieId), webhook(mollieId)]);
  await pay(mollieId, back.chargedBack(5000));
  expect(mail.subjects()).toEqual([
    toAdmin("De bank haalde geld terug: Jan Peeters"),
  ]);
  expect(await statesOf(id)).toEqual({ aap: "approved" });
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });
});

test("a chargeback after a reject: the bank gave it back, so we do not", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  await pay(mollieId);
  await reject(DB, admin, id, "Nee");
  change(mollieId, back.chargedBack(4000));
  await Promise.all([webhook(mollieId), webhook(mollieId)]);
  await webhook(mollieId);
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 6000,
  });
  await pay(mollieId, back.chargedBack(10000));
  await webhook(mollieId);
  expect(await paymentOf(id)).toMatchObject({
    status: "refunded",
    refund_cents: 0,
  });

  // The bank changed its mind, so now we have the money again.
  mail.subjects();
  await pay(mollieId, back.chargedBack(0));
  await webhook(mollieId);
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 10000,
    charged_back_at: null,
  });
  expect(mail.subjects()).toEqual([refund("100,00")]);
});

test("rejecting after a chargeback: only what the bank left", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  await pay(mollieId);
  await pay(mollieId, back.chargedBack(4000));
  await reject(DB, admin, id, "Nee");
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 6000,
  });
});

test("a reversed chargeback is forgotten, so a reject pays back", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId);
  await pay(mollieId, back.chargedBack(5000));
  expect((await paymentOf(id))?.charged_back_at).not.toBeNull();
  await pay(mollieId, back.chargedBack(0));
  expect(await paymentOf(id)).toMatchObject({
    status: "paid",
    charged_back_at: null,
  });
  await reject(DB, admin, id, "Nee");
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 5000,
  });
});

test("an old answer of Mollie does not undo a newer chargeback", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId);
  const old = structuredClone(mollie.payments.get(mollieId));
  await pay(mollieId, back.chargedBack(5000));
  await settle(DB, old as never);
  expect((await paymentOf(id))?.charged_back_at).not.toBeNull();
});

test("rejecting twice at once gives back one time the price", async () => {
  const { id, mollieId } = await checkout(["aap", "eten"]);
  await pay(mollieId);
  mail.subjects();
  const done = await Promise.allSettled([
    reject(DB, admin, id, "Nee"),
    reject(DB, admin, id, "Nee"),
    webhook(mollieId),
  ]);
  expect(done.map((d) => d.status).sort()).toEqual([
    "fulfilled",
    "fulfilled",
    "rejected",
  ]);
  expect(await paymentOf(id)).toMatchObject({
    status: "refund_needed",
    refund_cents: 10000,
  });
  expect(mail.subjects()).toHaveLength(2);
});

test("finds a payment when we could not save the id of Mollie", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await DB.exec("UPDATE payment SET mollie_id = NULL");
  await pay(mollieId);
  expect(await paymentOf(id)).toMatchObject({
    status: "paid",
    mollie_id: mollieId,
  });
});

test("the webhook: not ours 200, Mollie down 503, and no strange addresses", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await webhook("tr_unknown")).status).toBe(200);
  mollie.payments.set("tr_other", {
    ...{ id: "tr_other", status: "paid", _links: {}, metadata: null },
    amount: { currency: "EUR", value: "50.00" },
  });
  expect((await webhook("tr_other")).status).toBe(200);
  expect(mollie.calls).toHaveLength(2);
  for (const id of ["", "../payments", "tr_a/../b", "tr_a?b", "ord_1"]) {
    expect((await webhook(id)).status).toBe(200);
  }
  expect(mollie.calls).toHaveLength(2);

  const { id, mollieId } = await checkout(["aap"]);
  change(mollieId);
  mollie.isDown = true;
  expect((await webhook(mollieId)).status).toBe(503);
  Object.assign(env, { MOLLIE_API_KEY: "" });
  expect((await webhook(mollieId)).status).toBe(503);
  expect(await paymentOf(id)).toMatchObject({ status: "open" });
  expect(error).toHaveBeenCalled();
});

test("a failed email does not undo the money, and is not sent again", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {
    throw new Error("no email today");
  });
  expect((await pay(mollieId)).status).toBe(200);
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });
  expect(error).toHaveBeenCalledTimes(2);
  log.mockClear();
  await webhook(mollieId);
  expect(log).not.toHaveBeenCalled();
});
