import { timingSafeEqual } from "node:crypto";
import { siteUrl } from "../../site-url";
import { scramble } from "../limits";

/** What a link in an email is for. A link for one never works for the other. */
type Purpose = "renew" | "withdraw";

/** Our secret signs it for this one use of this one payment. */
const keyOf = (purpose: Purpose, paymentId: string) =>
  scramble(`${purpose} payment:${paymentId}`);

export function paymentUrl(purpose: Purpose, paymentId: string) {
  const search = new URLSearchParams({
    id: paymentId,
    key: keyOf(purpose, paymentId),
  });
  return siteUrl(`/sponsor/${purpose}?${search}`);
}

export function isPaymentKey(
  purpose: Purpose,
  paymentId: string,
  key: string,
): boolean {
  const right = Buffer.from(keyOf(purpose, paymentId));
  const given = Buffer.from(key);
  return right.length === given.length && timingSafeEqual(right, given);
}
