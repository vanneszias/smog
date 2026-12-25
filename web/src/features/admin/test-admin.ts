import { env } from "cloudflare:workers";
import { expect } from "vitest";
import type { User } from "../account/account";

export async function makeUser(role: User["role"], name = ""): Promise<string> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO user (id, name, email, role, created_at, updated_at)
    VALUES (?1, ?2, ?1 || '@example.com', ?3, 0, 0)`,
  )
    .bind(id, name, role)
    .run();
  return id;
}

/** What the log says about one thing, oldest first. */
export async function actionsOn(targetId: string) {
  const { results } = await env.DB.prepare(
    "SELECT action FROM log WHERE target_id = ?1 ORDER BY rowid",
  )
    .bind(targetId)
    .all<{ action: string }>();
  return results.map(({ action }) => action);
}

export const refuses = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toThrow(code);
