import { z } from "zod";
import { Email } from "../account/rules";

export const maxGestures = 10; // per payment
export const maxSponsorName = 35;
export const maxLogoBytes = 2 * 1024 * 1024;
export const maxLogoSide = 2000; // pixels
export const maxLine = 120;
export const maxReason = 1000;
export const maxAbout = 300;
export const withdrawDays = 14; // after the day of payment

export const day = 24 * 60 * 60_000;
export const year = 365 * day;

/** In cents, for one gesture and one year. */
export const pricePerGesture = (hasLogo: boolean) => (hasLogo ? 6000 : 5000);

/** The ten digits of a Belgian VAT number, or nothing when it is wrong. */
export function readVatNumber(typed: string): string | undefined {
  const digits = typed.replace(/[\s.]/g, "").replace(/^be/i, "");
  if (!/^\d{10}$/.test(digits)) return;
  const check = 97 - (Number(digits.slice(0, 8)) % 97);
  return check === Number(digits.slice(8)) ? digits : undefined;
}

/** One line, because it goes in a video or in the subject of an email. */
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}\u2028\u2029]*$/u);

export const SponsorName = line(maxSponsorName);

export const Reason = z
  .string()
  .trim()
  .min(1)
  .max(maxReason)
  .refine((value) => !value.includes("\0")); // the database stops reading there

/** What someone fills in. The slugs of the gestures, and never a price. */
export const SponsorInput = z.object({
  gestures: z
    .array(z.string().max(80))
    .min(1)
    .max(maxGestures)
    .refine((slugs) => new Set(slugs).size === slugs.length),
  sponsorName: SponsorName,
  email: Email,
  name: line(maxLine),
  company: z.union([z.literal(""), line(maxLine)]),
  invoice: z
    .object({
      name: line(maxLine),
      email: Email,
      vatNumber: z.string().max(maxLine), // checked apart, for a clear message
    })
    .optional(),
});
export type SponsorInput = z.output<typeof SponsorInput>;

/** One line, so nobody can write a whole letter to the address of someone else. */
export const WithdrawalInput = z.object({
  name: line(maxLine),
  email: Email,
  about: line(maxAbout).optional(), // not with a link
});
