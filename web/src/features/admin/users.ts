import { deleteAccount, type User } from "../account/account";
import { Refused } from "../refused";
import { logChange } from "./log";

/** At most 50 people with this in their email address or name. */
export async function findUsers(
  db: D1Database,
  search: string,
): Promise<User[]> {
  // Not LIKE: there % and _ mean something else, and D1 refuses a long one.
  const { results } = await db
    .prepare(
      `SELECT id, email, name, locale, role FROM user
      WHERE instr(lower(email), lower(?1)) OR instr(lower(name), lower(?1))
      ORDER BY email LIMIT 50`,
    )
    .bind(search.trim())
    .all<User>();
  return results;
}

async function getUserById(db: D1Database, id: string): Promise<User> {
  const user = await db
    .prepare("SELECT id, email, name, locale, role FROM user WHERE id = ?1")
    .bind(id)
    .first<User>();
  if (!user) throw new Refused("not_found");
  return user;
}

/** One statement checks and changes, so there is always an admin. */
export async function changeRole(
  db: D1Database,
  adminId: string,
  id: string,
  role: User["role"],
) {
  const [changed] = await db.batch([
    db
      .prepare(
        `UPDATE user SET role = ?2, updated_at = ?3
        WHERE id = ?1 AND role <> ?2
          AND (role <> 'admin' OR (SELECT count(*) FROM user WHERE role = 'admin') > 1)`,
      )
      .bind(id, role, Date.now()),
    logChange(db, adminId, "user.role", id),
  ]);
  if (changed?.meta.changes) return;
  const user = await getUserById(db, id);
  if (user.role !== role) throw new Refused("last_admin");
}

export async function deleteUser(db: D1Database, adminId: string, id: string) {
  await deleteAccount(await getUserById(db, id));
  // deleteAccount has its own batch. The admin is gone too when they deleted themselves.
  await db
    .prepare(
      `INSERT INTO log (id, user_id, action, target_id, created_at)
      VALUES (?1, (SELECT id FROM user WHERE id = ?2), 'user.delete', ?3, ?4)`,
    )
    .bind(crypto.randomUUID(), adminId, id, Date.now())
    .run();
}
