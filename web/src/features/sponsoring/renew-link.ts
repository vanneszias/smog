import { timingSafeEqual } from "node:crypto";
import { siteUrl } from "../../site-url";
import { scramble } from "../limits";

/** Our secret signs it for this one use. The end date is in the database. */
const keyOf = (paymentId: string) => scramble(`renew payment:${paymentId}`);

export function renewUrl(paymentId: string) {
  const search = new URLSearchParams({
    id: paymentId,
    key: keyOf(paymentId),
  });
  return siteUrl(`/sponsor/renew?${search}`);
}

export function isRenewKey(paymentId: string, key: string): boolean {
  const right = Buffer.from(keyOf(paymentId));
  const given = Buffer.from(key);
  return right.length === given.length && timingSafeEqual(right, given);
}
