import { z } from "zod";

export const maxName = 120;
export const maxDescription = 2000;
export const maxKeywords = 30;
export const maxKeyword = 60;
export const maxCategories = 20; // per gesture
export const maxCategoryName = 60;

export const maxVideoBytes = 100_000_000; // Cloudflare takes no bigger request, and converts no bigger file
export const maxVideoSeconds = 60; // Cloudflare cuts off the rest

/** Videos that an admin added. The ones copied from Mux have no "smog-". */
export const ownVideos = "videos/smog-";
const ownVideo = /^videos\/smog-[\da-f-]{36}\.mp4$/;

/** An upload waits here until it is converted. Nobody can open it. */
export const waitingVideos = "uploads/";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !value.includes("\0")); // the database stops reading there

/** Typed with commas in between. */
const Keywords = z
  .string()
  .transform((typed) => [
    ...new Set(
      typed
        .split(/[,\n]/)
        .map((keyword) => keyword.trim())
        .filter(Boolean),
    ),
  ])
  .pipe(z.array(text(maxKeyword)).max(maxKeywords))
  .transform((keywords) => keywords.join(", "));

const GestureText = z.object({
  name: text(maxName),
  description: text(maxDescription),
  keywords: Keywords,
});

/** No English or French name? Then there is no translation. */
export const GestureInput = z.object({
  texts: z.object({
    nl: GestureText.extend({ name: text(maxName).min(1) }),
    en: GestureText,
    fr: GestureText,
  }),
  categories: z.array(z.string()).max(maxCategories),
  published: z.boolean(),
  video: z.string().regex(ownVideo).optional(), // only with a new one
});

export const CategoryInput = z.object({
  nl: text(maxCategoryName).min(1),
  en: text(maxCategoryName),
  fr: text(maxCategoryName),
});
