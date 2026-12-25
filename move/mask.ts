import { randomBytes } from "node:crypto";
import type { Row } from "./sql";

// For staging. Nobody's email, name, list or payment gets out, and no email arrives.

/** The emails of people who stay real. No mask at all? Then everyone does. */
export type Mask = { keep: Set<string> } | undefined;

const isReal = (mask: Mask, email: string) => !mask || mask.keep.has(email);

export const maskedEmail = (id: string) => `${id}@example.invalid`;

export const maskPerson = <P extends { email: string; name: string }>(
  mask: Mask,
  person: P,
  id: string,
  number: number,
): P =>
  isReal(mask, person.email)
    ? person
    : { ...person, email: maskedEmail(id), name: `Persoon ${number}` };

/** `email` is of the owner. */
export const maskList = <
  L extends { name: string; notes: string; token: string | null },
>(
  mask: Mask,
  email: string,
  list: L,
  number: number,
): L =>
  isReal(mask, email)
    ? list
    : {
        ...list,
        name: `Lijst ${number}`,
        notes: "",
        token: list.token && randomBytes(32).toString("base64url"),
      };

/** Has the right last two digits, so our own check says yes. */
const fakeVatNumber = (number: number) =>
  String(number).padStart(8, "0") + String(97 - (number % 97)).padStart(2, "0");

/** The id of Mollie is always masked: staging must never ask for a real payment. */
export function maskPayment(mask: Mask, payment: Row, number: number): Row {
  if (!mask) return payment;
  const masked = { ...payment, mollie_id: `tr_masked_${payment.id}` };
  if (isReal(mask, String(payment.email))) return masked;
  const email = maskedEmail(String(payment.id));
  return {
    ...masked,
    email,
    name: `Sponsor ${number}`,
    company: payment.company ? `Bedrijf ${number}` : null,
    invoice_name: payment.invoice_name ? `Bedrijf ${number}` : null,
    invoice_email: payment.invoice_email ? email : null,
    vat_number: payment.vat_number ? fakeVatNumber(number) : null,
  };
}
