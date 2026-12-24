import { z } from "zod";
import { locales } from "../../locales";

export const maxName = 80;

export const Email = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Anything goes. What is not the code is a wrong code. */
export const Code = z.string().trim().max(20);

/** An empty name removes it. */
export const AccountChanges = z.object({
  name: z.string().trim().max(maxName).optional(),
  locale: z.enum(locales).optional(),
});
