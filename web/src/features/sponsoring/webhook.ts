import { env } from "cloudflare:workers";
import { logError } from "../../log";
import { getMolliePayment, MollieId, type MolliePayment } from "./mollie";
import { settle } from "./settle";

/**
 * Mollie only sends an id. Anyone can send one, so we ask Mollie what happened. It
 * tries again after any answer but 200.
 */
export async function answerWebhook(request: Request): Promise<Response> {
  const body = new URLSearchParams(await request.text());
  const id = MollieId.safeParse(body.get("id"));
  if (!id.success) return new Response(null, { status: 200 });

  let mollie: MolliePayment | undefined;
  try {
    mollie = await getMolliePayment(id.data);
  } catch (error) {
    logError("[mollie] Failed to read a payment:", error);
    return new Response(null, { status: 503 });
  }
  if (mollie) await settle(env.DB, mollie);
  return new Response(null, { status: 200 });
}
