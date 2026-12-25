import { type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { z } from "zod";
import { list } from "../../db/schema";
import type { User } from "../account/account";
import { getList, type List, readLists } from "../lists/lists";
import type { NewList } from "../lists/rules";

// A lesson is a list for teachers. They change it with the functions of lists.

const isLesson = sql`(list.for_teachers = 1)`;

export const mayChange = (user: User, lesson: List) =>
  user.role === "admin" || lesson.ownerId === user.id;

/** The same rule for the database. Only for a teacher or an admin. */
export const canChange = (user: User): SQL =>
  user.role === "admin"
    ? isLesson
    : sql`(${isLesson} AND list.owner_id = ${user.id})`;

/** The lessons of every teacher, with the newest change first. */
export const getLessons = (db: D1Database): Promise<List[]> =>
  readLists(db, isLesson);

export const getLesson = (db: D1Database, id: string): Promise<List> =>
  getList(db, isLesson, id);

export async function createLesson(
  db: D1Database,
  ownerId: string,
  { name, notes }: z.infer<typeof NewList>,
): Promise<string> {
  const id = crypto.randomUUID();
  await drizzle(db).insert(list).values({
    id,
    ownerId,
    name,
    notes,
    forTeachers: 1,
    updatedAt: Date.now(),
  });
  return id;
}
