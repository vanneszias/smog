import { env } from "cloudflare:workers";
import { logError } from "../../log";
import { getMolliePayment, MollieId } from "./mollie";
import { settle } from "./settle";

/**
 * Mollie only sends an id. Anyone can send one, so we ask Mollie what happened. It
 * tries again after any answer but 200.
 */
export async function answerWebhook(request: Request): Promise<Response> {
  const body = new URLSearchParams(await request.text());
  const id = MollieId.safeParse(body.get("id"));
  if (!id.success) return new Response(null, { status: 200 });

  try {
    const mollie = await getMolliePayment(id.data);
    if (mollie) await settle(env.DB, mollie);
  } catch (error) {
    logError("[mollie] Failed to settle a payment:", error);
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 200 });
}
