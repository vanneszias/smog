import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { z } from "zod";
import { gesture, teacherNote } from "../../db/schema";
import { logError } from "../../log";
import { Refused } from "../refused";
import { drawingType } from "./drawing";
import type { NoteTexts, Place } from "./rules";

// Private, and partly the work of someone else. Only for teachers.

type Note = typeof teacherNote.$inferSelect;

const drawingOf = { "1": "drawing1", "2": "drawing2" } as const;

async function findNote(db: D1Database, slug: string) {
  const [found] = await drizzle(db)
    .select({ gestureId: gesture.id, note: teacherNote })
    .from(gesture)
    .leftJoin(teacherNote, eq(teacherNote.gestureId, gesture.id))
    .where(and(eq(gesture.slug, slug), eq(gesture.published, 1)));
  if (!found) throw new Refused("not_found");
  return found;
}

export const getNote = async (db: D1Database, slug: string) =>
  (await findNote(db, slug)).note;

/** `seen` is the `updatedAt` the teacher saw, or 0 when there was no note. */
async function write(
  db: D1Database,
  gestureId: string,
  seen: number,
  changes: Partial<Note>,
) {
  // Always higher, so the same number never means another version.
  const values = { ...changes, updatedAt: Math.max(Date.now(), seen + 1) };
  const saved = await drizzle(db)
    .insert(teacherNote)
    .values({ ...values, gestureId })
    .onConflictDoUpdate({
      target: teacherNote.gestureId,
      set: values,
      setWhere: eq(teacherNote.updatedAt, seen),
    })
    .returning({ gestureId: teacherNote.gestureId });
  if (!saved.length) throw new Refused("changed");
}

export async function saveNote(
  db: D1Database,
  slug: string,
  seen: number,
  texts: z.infer<typeof NoteTexts>,
) {
  const { gestureId } = await findNote(db, slug);
  await write(db, gestureId, seen, texts);
}

/** The note no longer uses it, so a file that stays behind is no reason to fail. */
async function dropFile(files: R2Bucket, key: string | null | undefined) {
  if (!key) return;
  await files
    .delete(key)
    .catch((error) =>
      logError("[teaching] Failed to delete a drawing:", error),
    );
}

export async function saveDrawing(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  slug: string,
  place: Place,
  seen: number,
  bytes: ArrayBuffer,
) {
  const contentType = drawingType(bytes);
  if (!contentType) throw new Refused("bad_drawing");
  const { gestureId, note } = await findNote(DB, slug);
  const key = `drawings/${crypto.randomUUID()}`;
  await FILES.put(key, bytes, { httpMetadata: { contentType } });
  try {
    await write(DB, gestureId, seen, { [drawingOf[place]]: key });
  } catch (error) {
    await dropFile(FILES, key);
    throw error;
  }
  await dropFile(FILES, note?.[drawingOf[place]]);
}

export async function removeDrawing(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  slug: string,
  place: Place,
  seen: number,
) {
  const { gestureId, note } = await findNote(DB, slug);
  await write(DB, gestureId, seen, { [drawingOf[place]]: null });
  await dropFile(FILES, note?.[drawingOf[place]]);
}

export async function getDrawing(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  slug: string,
  place: Place,
): Promise<R2ObjectBody> {
  const key = (await getNote(DB, slug))?.[drawingOf[place]];
  const file = key && (await FILES.get(key));
  if (!file) throw new Refused("not_found");
  return file;
}
