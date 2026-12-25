import { env } from "cloudflare:workers";
import { vi } from "vitest";
import app from "../../api/app";
import { startCheckout } from "./checkout";

type Payment = Record<string, unknown> & { id: string; status: string };

/** A small Mollie. Payments live here, and the tests change them. */
export const mollie = {
  payments: new Map<string, Payment>(),
  isDown: false,
  onGet: undefined as (() => Promise<unknown>) | undefined,
  calls: [] as { method: string; path: string; key: string | null }[],
};

const euro = (cents: number) => ({
  currency: "EUR",
  value: (cents / 100).toFixed(2),
});

async function answer(input: unknown, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  if (url.origin !== "https://api.mollie.com") throw new Error(`Not ${url}`);
  const method = init?.method ?? "GET";
  const key = new Headers(init?.headers).get("Idempotency-Key");
  mollie.calls.push({ method, path: url.pathname, key });
  if (mollie.isDown) return new Response(null, { status: 503 });
  if (method === "POST") {
    const id = `tr_${crypto.randomUUID().replaceAll("-", "")}`;
    const payment = {
      ...(JSON.parse(String(init?.body)) as object),
      id,
      status: "open",
      isCancelable: true,
      _links: { checkout: { href: `https://pay.example/${id}` } },
    };
    mollie.payments.set(id, payment);
    return Response.json(payment, { status: 201 });
  }
  const payment = mollie.payments.get(url.pathname.split("/").at(-1) ?? "");
  if (!payment) return new Response(null, { status: 404 });
  if (method === "GET") await mollie.onGet?.();
  if (method === "DELETE") {
    if (!payment.isCancelable) return new Response(null, { status: 422 });
    Object.assign(payment, { status: "canceled", isCancelable: false });
  }
  return Response.json(payment);
}

export function startMollie() {
  Object.assign(env, { MOLLIE_API_KEY: "test_fake" });
  mollie.payments.clear();
  mollie.calls.length = 0;
  mollie.isDown = false;
  mollie.onGet = undefined;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
    answer(input, init),
  );
}

/** Pays it, or gives it another status. */
export function change(mollieId: string, more: object = {}) {
  const payment = mollie.payments.get(mollieId) as Payment;
  Object.assign(payment, { status: "paid", isCancelable: false }, more);
}

export const back = {
  refunded: (cents: number) => ({ amountRefunded: euro(cents) }),
  chargedBack: (cents: number) => ({ amountChargedBack: euro(cents) }),
};

export const webhook = (id: string) =>
  app.request(
    "/api/webhooks/mollie",
    { method: "POST", body: new URLSearchParams({ id }) },
    env,
  );

export const pay = async (mollieId: string, more?: object) => {
  change(mollieId, more);
  return webhook(mollieId);
};

export function sponsorForm(
  gestures: string[],
  more: Record<string, string | File> = {},
) {
  const form = new FormData();
  const fields = {
    sponsorName: "Bakkerij Jan",
    name: "Jan Peeters",
    email: "jan@example.com",
    company: "",
    ...more,
  };
  for (const slug of gestures) form.append("gesture", slug);
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return form;
}

/** Fills in the form and gives both ids. */
export async function checkout(
  gestures: string[],
  more?: Record<string, string | File>,
) {
  const url = await startCheckout(env, sponsorForm(gestures, more), "nl", {
    ip: crypto.randomUUID(),
    here: "https://smog.example",
  });
  const mollieId = url.split("/").at(-1) ?? "";
  const id = await env.DB.prepare("SELECT id FROM payment WHERE mollie_id = ?1")
    .bind(mollieId)
    .first<string>("id");
  return { id: String(id), mollieId };
}

/** "review", or "ended unpaid", by gesture. */
export async function statesOf(paymentId: string) {
  const { results } = await env.DB.prepare(
    `SELECT slug, trim(status || ' ' || coalesce(end_reason, '')) AS state
    FROM sponsorship JOIN gesture ON gesture.id = gesture_id WHERE payment_id = ?1`,
  )
    .bind(paymentId)
    .all<{ slug: string; state: string }>();
  return Object.fromEntries(results.map(({ slug, state }) => [slug, state]));
}

export const paymentOf = (id: string) =>
  env.DB.prepare("SELECT * FROM payment WHERE id = ?1")
    .bind(id)
    .first<Record<string, unknown>>();

export const sponsorshipOf = (paymentId: string) =>
  env.DB.prepare("SELECT * FROM sponsorship WHERE payment_id = ?1")
    .bind(paymentId)
    .first<{
      id: string;
      status: string;
      slot: string;
      starts_at: number;
      ends_at: number;
      logo: string | null;
      display_name: string;
    }>()
    .then((row) => {
      if (!row) throw new Error("No sponsorship");
      return row;
    });

export async function clearSponsoring() {
  await env.DB.batch(
    ["withdrawal", "sponsorship", "payment", "log", "user", "verification"].map(
      (table) => env.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
}

/** Collects the emails, which go to the console here. */
export function catchMail() {
  const spy = vi.spyOn(console, "log").mockImplementation(() => {});
  return {
    /** What went out since the last look, sorted: "jan@example.com: subject". */
    subjects: () => {
      const lines = spy.mock.calls.map(([line]) => String(line));
      spy.mockClear();
      return lines
        .map((line) => line.split("\n")[0]?.replace("[email] To ", ""))
        .sort();
    },
    texts: () => spy.mock.calls.map(([line]) => String(line)).join("\n"),
  };
}

export const png = (size = 45) => {
  const view = new DataView(new ArrayBuffer(size));
  view.setBigUint64(0, 0x89504e470d0a1a0an);
  view.setUint32(12, 0x49484452);
  view.setUint32(16, 2);
  view.setUint32(20, 2);
  view.setUint32(size - 8, 0x49454e44);
  return new File([view.buffer], "logo.png", { type: "image/png" });
};
