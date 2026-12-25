import { logError } from "../log";
import { ownVideos, waitingVideos } from "./admin/rules";
import { deleteNeverPaid } from "./sponsoring/jobs";
import { day, year } from "./sponsoring/rules";
import { deleteOldWithdrawals } from "./sponsoring/withdraw";

/** Files in this folder that no row uses. A new one can be of someone who is saving now. */
async function deleteUnusedFiles(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  prefix: string,
  usedKeys: string,
) {
  let cursor: string | undefined;
  do {
    const page = await FILES.list({ prefix, cursor });
    cursor = page.truncated ? page.cursor : undefined;
    const old = page.objects
      .filter(({ uploaded }) => uploaded.getTime() < Date.now() - day)
      .map(({ key }) => key);
    const { results } = await DB.prepare(
      `SELECT value AS key FROM json_each(?1)
      WHERE NOT EXISTS (SELECT 1 FROM (${usedKeys}) WHERE used = value)`,
    )
      .bind(JSON.stringify(old))
      .all<{ key: string }>();
    if (results.length) await FILES.delete(results.map(({ key }) => key));
  } while (cursor);
}

/** Every night. When one part fails, the others still run. */
export async function cleanUp(env: Pick<Env, "DB" | "FILES">) {
  const { DB } = env;
  const now = Date.now();
  const deleteBefore = (table: string, column: string, time: number) =>
    DB.prepare(`DELETE FROM ${table} WHERE ${column} < ?1`).bind(time).run();

  const parts = await Promise.allSettled([
    deleteBefore("session", "expires_at", now),
    deleteBefore("verification", "expires_at", now),
    deleteBefore("log", "created_at", now - 3 * year),
    deleteNeverPaid(DB), // the logos of these go the next night
    deleteOldWithdrawals(DB),
    deleteUnusedFiles(
      env,
      "drawings/",
      "SELECT drawing_1 AS used FROM teacher_note UNION ALL SELECT drawing_2 FROM teacher_note",
    ),
    deleteUnusedFiles(env, "logos/", "SELECT logo AS used FROM sponsorship"),
    // Never the videos copied from Mux: the import may still need them.
    deleteUnusedFiles(env, ownVideos, "SELECT video AS used FROM gesture"),
    deleteUnusedFiles(env, waitingVideos, "SELECT NULL AS used"), // an upload that broke off
  ]);
  for (const part of parts) {
    if (part.status === "rejected") {
      logError("[cleanup] Failed to clean up:", part.reason);
    }
  }
}
