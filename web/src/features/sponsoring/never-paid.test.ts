import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { makeUser } from "../admin/test-admin";
import { cleanUp } from "../cleanup";
import { deleteNeverPaid, finishOldPayments } from "./jobs";
import { paymentUrl } from "./payment-links";
import { startRenewal } from "./renew";
import { approve, markPaid, markRefunded, reject, stop } from "./review";
import { day } from "./rules";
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
} from "./test-mollie";

const { DB } = env;
const start = Date.now();
let clock = start;
let admin: string;

beforeEach(async () => {
  clock = start;
  vi.spyOn(Date, "now").mockImplementation(() => clock);
  await clearSponsoring();
  startMollie();
  catchMail();
  admin = await makeUser("admin");
});
afterEach(() => vi.restoreAllMocks());

const isGone = async (id: string) =>
  !(await paymentOf(id)) && Object.keys(await statesOf(id)).length === 0;

async function renew(id: string) {
  const key = new URL(paymentUrl("renew", id)).searchParams.get("key") ?? "";
  const url = await startRenewal(DB, id, key, "https://smog.example");
  const mollieId = url.split("/").at(-1) ?? "";
  const paymentId = await DB.prepare(
    "SELECT id FROM payment WHERE mollie_id = ?1",
  )
    .bind(mollieId)
    .first<string>("id");
  return { mollieId, id: String(paymentId) };
}

test.each(["failed", "canceled", "expired"])(
  "%s: deleted after 30 days, not earlier",
  async (status) => {
    const { id, mollieId } = await checkout(["aap", "eten"]);
    await pay(mollieId, { status });
    clock += 30 * day;
    await cleanUp(env);
    expect(await isGone(id)).toBe(false);
    clock += 1;
    await cleanUp(env);
    expect(await isGone(id)).toBe(true);
  },
);

test("a webhook for a deleted payment ends quietly", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, { status: "expired" });
  clock += 31 * day;
  await deleteNeverPaid(DB);
  expect(await isGone(id)).toBe(true);
  for (const status of ["expired", "paid"]) {
    expect((await pay(mollieId, { status })).status).toBe(200);
  }
  expect(await isGone(id)).toBe(true);
});

test("Mollie does not know it, or never made it: deleted too", async () => {
  const imported = await checkout(["aap"]); // like the masked ones on staging
  const lost = await checkout(["eten"]);
  mollie.payments.delete(imported.mollieId);
  await DB.exec("UPDATE payment SET status = 'failed'");
  await DB.exec(
    "UPDATE sponsorship SET status = 'ended', end_reason = 'unpaid'",
  );
  await DB.prepare("UPDATE payment SET mollie_id = NULL WHERE id = ?1")
    .bind(lost.id)
    .run();
  clock += 31 * day;
  await deleteNeverPaid(DB);
  expect(await isGone(imported.id)).toBe(true);
  expect(await isGone(lost.id)).toBe(true);
});

test("an unpaid renewal that was stopped goes, the year before it stays", async () => {
  const live = await checkout(["aap"]);
  await pay(live.mollieId);
  await approve(DB, admin, live.id);
  const next = await renew(live.id);
  clock += day + 1;
  await stop(DB, admin, live.id);
  await finishOldPayments(DB);
  expect(await statesOf(next.id)).toEqual({ aap: "ended cancelled" });
  clock += 30 * day;
  await deleteNeverPaid(DB);
  expect(await isGone(next.id)).toBe(true);
  expect(await statesOf(live.id)).toEqual({ aap: "ended cancelled" });
});

test.each(["open", "pending", "authorized"])(
  "still %s at Mollie: it waits, and can still be paid",
  async (status) => {
    const { id, mollieId } = await checkout(["aap"]);
    await pay(mollieId, { status: "expired" });
    change(mollieId, { status });
    clock += 31 * day;
    await deleteNeverPaid(DB);
    expect(await statesOf(id)).toEqual({ aap: "ended unpaid" });
    await pay(mollieId);
    expect(await statesOf(id)).toEqual({ aap: "review" });
  },
);

test("paid at Mollie after all, and we missed it: that counts", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, { status: "expired" });
  change(mollieId);
  clock += 31 * day;
  await deleteNeverPaid(DB);
  expect(await statesOf(id)).toEqual({ aap: "review" });
  expect(await paymentOf(id)).toMatchObject({ status: "paid" });
});

test("Mollie is down, or we have no key: nothing goes, and the next night it does", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, { status: "expired" });
  clock += 31 * day;
  mollie.isDown = true;
  await deleteNeverPaid(DB);
  mollie.isDown = false;
  Object.assign(env, { MOLLIE_API_KEY: "" });
  await deleteNeverPaid(DB);
  expect(await isGone(id)).toBe(false);
  Object.assign(env, { MOLLIE_API_KEY: "test_fake" });
  await deleteNeverPaid(DB);
  expect(await isGone(id)).toBe(true);
});

type Made = Awaited<ReturnType<typeof checkout>>;
const live = async ({ id, mollieId }: Made) => {
  await pay(mollieId);
  await approve(DB, admin, id);
};
const rejected = async ({ id, mollieId }: Made) => {
  await pay(mollieId);
  await reject(DB, admin, id, "Nee");
};

/** Everything where money came in, or still can. */
const stays: Record<string, (made: Made) => Promise<unknown>> = {
  "still open here": async () => {},
  "paid, in review": ({ mollieId }) => pay(mollieId),
  "marked as paid by hand": ({ id }) => markPaid(DB, admin, id),
  approved: live,
  "stopped by an admin": async (made) => {
    await live(made);
    await stop(DB, admin, made.id);
  },
  "refund needed": rejected,
  refunded: async (made) => {
    await rejected(made);
    await markRefunded(DB, admin, made.id, 5000);
  },
  "refunded a part": ({ mollieId }) => pay(mollieId, back.refunded(1000)),
  "charged back": ({ mollieId }) => pay(mollieId, back.chargedBack(5000)),
  "paid late": async ({ mollieId }) => {
    await pay(mollieId, { status: "expired" });
    await pay(mollieId);
  },
  "wrong currency": ({ mollieId }) =>
    pay(mollieId, { amount: { currency: "USD", value: "50.00" } }),
};

test.each(Object.entries(stays))("%s: never deleted", async (_, make) => {
  const made = await checkout(["aap"]);
  await make(made);
  const before = [await paymentOf(made.id), await statesOf(made.id)];
  clock += 400 * day;
  await deleteNeverPaid(DB);
  expect([await paymentOf(made.id), await statesOf(made.id)]).toEqual(before);
});

test.each([
  "UPDATE payment SET paid_at = 1",
  "UPDATE payment SET owed_cents = 1",
  "UPDATE payment SET refunded_cents = 1",
  "UPDATE payment SET charged_back_cents = 1",
  "UPDATE sponsorship SET end_reason = 'expired'",
  "UPDATE sponsorship SET end_reason = 'rejected'",
  "UPDATE sponsorship SET status = 'unpaid', end_reason = NULL",
  "UPDATE sponsorship SET status = 'review', end_reason = NULL",
  "UPDATE sponsorship SET status = 'approved', end_reason = NULL, starts_at = 1, ends_at = 9e15",
  "UPDATE sponsorship SET status = 'approved', slot = 'next', end_reason = NULL, starts_at = 1, ends_at = 9e15",
])("failed, but something is odd: %s", async (sql) => {
  const { id, mollieId } = await checkout(["aap"]);
  await pay(mollieId, { status: "expired" });
  await DB.exec(sql);
  clock += 31 * day;
  await deleteNeverPaid(DB);
  expect(await isGone(id)).toBe(false);
});
