import { z } from "zod";
import { locales } from "../../locales";

export const maxName = 80;

export const providers = ["google", "apple"] as const;
export type Provider = (typeof providers)[number];

/** What can go wrong at Google or Apple. It is in the address of our page to sign in. */
export const signInErrors = [
  "cancelled",
  "failed",
  "no_email",
  "too_many",
] as const;
export type SignInError = (typeof signInErrors)[number];

export const Email = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Anything goes. What is not the code is a wrong code. */
export const Code = z.string().trim().max(20);

/** An empty name removes it. */
export const AccountChanges = z.object({
  name: z.string().trim().max(maxName).optional(),
  locale: z.enum(locales).optional(),
});
