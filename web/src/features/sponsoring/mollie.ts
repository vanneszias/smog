import { env } from "cloudflare:workers";
import { z } from "zod";
import type { Locale } from "../../locales";
import { logError } from "../../log";
import { siteUrl } from "../../site-url";
import { Refused } from "../refused";

/** A secret, so it can be missing. */
function mollieKey() {
  const key = (env as { MOLLIE_API_KEY?: string }).MOLLIE_API_KEY;
  if (key && env.NOINDEX === "true" && !key.startsWith("test_")) {
    logError("[mollie] Not used:", "staging only takes a key for testing");
    return;
  }
  // Every payment sends emails, and those would link to nowhere.
  if (key && !env.SITE_URL && !import.meta.env.DEV) {
    logError("[mollie] Not used:", "SITE_URL is empty");
    return;
  }
  return key;
}

export const canPay = () => Boolean(mollieKey());

export const MollieId = z.string().regex(/^tr_\w{1,64}$/); // it goes in an address

const Amount = z.object({ currency: z.string(), value: z.string() });

const MolliePayment = z.object({
  id: MollieId,
  status: z.string(),
  amount: Amount,
  amountRefunded: Amount.nullish(),
  amountChargedBack: Amount.nullish(),
  metadata: z.unknown(),
  isCancelable: z.boolean().nullish(),
  _links: z.object({ checkout: z.object({ href: z.url() }).nullish() }),
});
export type MolliePayment = z.output<typeof MolliePayment>;

/** Nothing when Mollie does not know it. Throws when Mollie does not work. */
async function callMollie(
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: object,
  idempotencyKey?: string,
): Promise<MolliePayment | undefined> {
  const key = mollieKey();
  if (!key) throw new Refused("no_payments");
  const response = await fetch(`https://api.mollie.com/v2/payments${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(body && { "Content-Type": "application/json" }),
      ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000), // Mollie waits 15 seconds for our webhook
  });
  if (response.status === 404) return;
  if (!response.ok) throw new Error(`Mollie answered ${response.status}`);
  return MolliePayment.parse(await response.json());
}

export const getMolliePayment = async (id: string) =>
  callMollie("GET", `/${MollieId.parse(id)}`);

export const cancelMolliePayment = async (id: string) =>
  callMollie("DELETE", `/${MollieId.parse(id)}`);

const mollieLocales = { nl: "nl_BE", en: "en_US", fr: "fr_BE" } as const;

/** Our own id goes along, so a retry never makes a second payment. */
export async function createMolliePayment(
  payment: { id: string; amountCents: number; locale: Locale },
  description: string,
  here: string,
) {
  const webhookUrl = siteUrl("/api/webhooks/mollie", here);
  const created = await callMollie(
    "POST",
    "",
    {
      amount: {
        currency: "EUR",
        value: (payment.amountCents / 100).toFixed(2),
      },
      description,
      redirectUrl: siteUrl(`/sponsor/result/${payment.id}`, here),
      // Mollie refuses an address on your own computer.
      ...(webhookUrl.startsWith("https:") && { webhookUrl }),
      locale: mollieLocales[payment.locale],
      metadata: { paymentId: payment.id },
    },
    payment.id,
  );
  const checkoutUrl = created?._links.checkout?.href;
  if (!created || !checkoutUrl) throw new Error("Mollie gave no checkout");
  return { mollieId: created.id, checkoutUrl };
}

/** Without an amount it is 0. Look at the currency yourself. */
export const centsOf = (amount?: z.output<typeof Amount> | null) =>
  Math.round(Number(amount?.value ?? 0) * 100);
