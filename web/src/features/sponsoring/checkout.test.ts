import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getResult, listFreeGestures, startCheckout } from "./checkout";
import { canPay } from "./mollie";
import { pricePerGesture, readVatNumber } from "./rules";
import {
  catchMail,
  checkout,
  clearSponsoring,
  mollie,
  pay,
  paymentOf,
  png,
  sponsorForm,
  sponsorshipOf,
  startMollie,
  statesOf,
} from "./test-mollie";

const { DB } = env;

beforeEach(async () => {
  await clearSponsoring();
  startMollie();
  catchMail();
});
afterEach(() => vi.restoreAllMocks());

const start = (form: FormData, ip = "1.2.3.4", here = "https://smog.example") =>
  startCheckout(env, form, "nl", { ip, here });
const count = (table: string) =>
  DB.prepare(`SELECT count(*) AS n FROM ${table}`).first("n");

test("50 euro for a gesture, and 10 more with a logo", () => {
  expect(pricePerGesture(false)).toBe(5000);
  expect(pricePerGesture(true)).toBe(6000);
});

test("the server sets the price and tells Mollie our own id", async () => {
  const form = sponsorForm(["aap", "eten"], { logo: png(), amount: "1" });
  await start(form);
  const [sent] = [...mollie.payments.values()];
  const id = String(mollie.calls[0]?.key);
  expect(sent).toMatchObject({
    amount: { currency: "EUR", value: "120.00" },
    redirectUrl: `https://smog.example/sponsor/result/${id}`,
    webhookUrl: "https://smog.example/api/webhooks/mollie",
    locale: "nl_BE",
    metadata: { paymentId: id },
  });
  expect(await paymentOf(id)).toMatchObject({
    amount_cents: 12000,
    mollie_id: sent?.id,
    company: null,
    vat_number: null,
  });
  expect(await statesOf(id)).toEqual({ aap: "unpaid", eten: "unpaid" });
});

test("Mollie gets no webhook address of your own computer", async () => {
  await start(sponsorForm(["aap"]), "", "http://localhost:5173");
  expect([...mollie.payments.values()][0]).not.toHaveProperty("webhookUrl");
});

test("checks a Belgian VAT number", () => {
  // 97 - (01234567 mod 97) = 49
  for (const typed of ["0123456749", "BE 0123.456.749", "be0123456749"]) {
    expect(readVatNumber(typed)).toBe("0123456749");
  }
  for (const typed of ["", "0123456748", "123456749", "NL0123456749", "x"]) {
    expect(readVatNumber(typed)).toBeUndefined();
  }
});

test("keeps what the invoice needs", async () => {
  const invoice = {
    wantsInvoice: "on",
    invoiceName: "Jan BV",
    invoiceEmail: "Facturen@example.com",
  };
  const { id } = await checkout(["aap"], {
    ...invoice,
    vatNumber: "BE 0123.456.749",
  });
  expect(await paymentOf(id)).toMatchObject({
    invoice_name: "Jan BV",
    invoice_email: "facturen@example.com",
    vat_number: "0123456749",
  });
  const wrong = { ...invoice, vatNumber: "BE 0123.456.748" };
  await expect(start(sponsorForm(["eten"], wrong))).rejects.toThrow("bad_vat");
});

test("refuses a wrong form, and holds nothing then", async () => {
  const many = Array.from({ length: 11 }, (_, i) => `g${i}`);
  for (const form of [
    sponsorForm([]),
    sponsorForm(["aap", "aap"]),
    sponsorForm(many),
    sponsorForm(["aap"], { sponsorName: " " }),
    sponsorForm(["aap"], { sponsorName: "a".repeat(36) }),
    sponsorForm(["aap"], { sponsorName: "a\nb" }),
    sponsorForm(["aap"], { sponsorName: "a\0b" }),
    sponsorForm(["aap"], { name: "" }),
    sponsorForm(["aap"], { email: "jan" }),
    sponsorForm(["aap"], { wantsInvoice: "on" }),
  ]) {
    await expect(start(form)).rejects.toThrow("bad_form");
  }
  const svg = new File(["<svg/>"], "logo.png", { type: "image/png" });
  await expect(start(sponsorForm(["aap"], { logo: svg }))).rejects.toThrow(
    "bad_logo",
  );
  expect(await count("payment")).toBe(0);
  expect(mollie.calls).toEqual([]);
});

test("holds all gestures or none, also when two people pay at once", async () => {
  const done = await Promise.allSettled([
    start(sponsorForm(["aap", "eten"])),
    start(sponsorForm(["eten", "mama"])),
  ]);
  expect(done.map((d) => d.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(await count("payment")).toBe(1);
  expect(await count("sponsorship")).toBe(2);
});

test("refuses a gesture that is not published or does not exist", async () => {
  await DB.exec("UPDATE gesture SET published = 0 WHERE slug = 'mama'");
  await expect(start(sponsorForm(["aap", "mama"]))).rejects.toThrow(
    "gesture_taken",
  );
  await DB.exec("UPDATE gesture SET published = 1 WHERE slug = 'mama'");
  await expect(start(sponsorForm(["aap", "nope"]))).rejects.toThrow(
    "gesture_taken",
  );
  expect(await count("payment")).toBe(0);
  expect(await count("sponsorship")).toBe(0);
});

test("only offers free gestures", async () => {
  await checkout(["aap"]);
  const free = await listFreeGestures(DB, "nl");
  expect(free.map(({ slug }) => slug)).toEqual([
    "appel",
    "drinken",
    "eten",
    "mama",
    "slapen",
  ]);
});

test("frees the gestures at once when Mollie does not work", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mollie.isDown = true;
  await expect(start(sponsorForm(["aap"]))).rejects.toThrow("payment_failed");
  mollie.isDown = false;
  await start(sponsorForm(["aap"]));
});

test("10 checkouts a day from one network", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mollie.isDown = true;
  for (let i = 0; i < 10; i++) {
    const ip = `2001:db8:1:2::${i}`;
    await expect(start(sponsorForm(["aap"]), ip)).rejects.toThrow(
      "payment_failed",
    );
  }
  const again = () => start(sponsorForm(["aap"]), "2001:db8:1:2:3::4");
  await expect(again()).rejects.toThrow("too_many_checkouts");
  mollie.isDown = false;
  await start(sponsorForm(["aap"]), "5.6.7.8");
  const later = Date.now() + 25 * 60 * 60_000;
  vi.spyOn(Date, "now").mockReturnValue(later);
  await DB.exec("DELETE FROM sponsorship");
  await again();
});

test("without a key nothing can be paid, and staging only takes a test key", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  Object.assign(env, { MOLLIE_API_KEY: undefined });
  await expect(start(sponsorForm(["aap"]))).rejects.toThrow("no_payments");
  Object.assign(env, { MOLLIE_API_KEY: "live_fake" });
  expect(canPay()).toBe(true);
  Object.assign(env, { NOINDEX: "true" });
  expect(canPay()).toBe(false);
  await expect(start(sponsorForm(["aap"]))).rejects.toThrow("no_payments");
  Object.assign(env, { MOLLIE_API_KEY: "test_fake" });
  expect(canPay()).toBe(true);
  Object.assign(env, { NOINDEX: "false" });
  expect(await count("payment")).toBe(0);
});

test("online, nothing can be paid without the address of the site", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("DEV", false);
  expect(canPay()).toBe(false); // an email would link to localhost
  Object.assign(env, { SITE_URL: "https://smog.example" });
  expect(canPay()).toBe(true);
  Object.assign(env, { SITE_URL: "" });
  vi.unstubAllEnvs();
  expect(canPay()).toBe(true);
});

test("the page after paying says nothing about the person", async () => {
  const { id, mollieId } = await checkout(["aap"]);
  expect(await getResult(DB, id)).toEqual({ status: "open", isRenewal: false });
  await pay(mollieId);
  expect(await getResult(DB, id)).toEqual({ status: "paid", isRenewal: false });
  const { id: sponsorshipId } = await sponsorshipOf(id);
  for (const other of ["", "1", mollieId, sponsorshipId]) {
    await expect(getResult(DB, other)).rejects.toThrow("not_found");
  }
});
