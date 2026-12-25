import { z } from "zod";

export const noteFields = [
  "handshape",
  "place",
  "orientation",
  "movement",
  "note",
] as const;

export const maxText = 2000;
export const maxCredit = 120;
export const maxPdfGestures = 150;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !value.includes("\0")); // the database stops reading there

export const NoteTexts = z.object({
  handshape: text(maxText),
  place: text(maxText),
  orientation: text(maxText),
  movement: text(maxText),
  note: text(maxText),
  drawingCredit: text(maxCredit),
});

/** The first or the second drawing of a gesture. */
export const Place = z.enum(["1", "2"]);
export type Place = z.infer<typeof Place>;

/** `seen` is the version the page shows. */
export const DrawingUpload = z
  .instanceof(FormData)
  .transform((form): unknown => Object.fromEntries(form))
  .pipe(
    z.object({
      slug: z.string(),
      place: Place,
      seen: z.coerce.number(),
      file: z.instanceof(File),
    }),
  );
