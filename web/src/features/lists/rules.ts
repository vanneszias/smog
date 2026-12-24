import { z } from "zod";

export const maxLists = 100; // per person, without favorites and lessons
export const maxGestures = 500; // per list, favorites have no limit
export const maxName = 80;
export const maxNotes = 280;

export const Slugs = z.array(z.string().max(100)).max(2000); // we have about 500

export const NewList = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(maxName)
    .refine((name) => !name.includes("\0")), // the database stops reading there
  notes: z.string().trim().max(maxNotes).optional(),
});

export const ListChanges = NewList.partial().extend({
  gestures: Slugs.optional(),
});
