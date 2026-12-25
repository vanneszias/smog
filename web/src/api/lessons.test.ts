import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { call, matchesFile, signIn } from "./test-client";

test("sample", async () => {
  const token = await signIn("teacher@example.com");
  await env.DB.exec("UPDATE user SET role = 'teacher'");
  await env.DB.exec(
    `INSERT INTO list (id, owner_id, name, notes, for_teachers, updated_at)
     SELECT 'lesson-1', id, 'Les 1', 'Eten en drinken', 1, 1798106400000 FROM user
     UNION ALL SELECT 'lesson-2', id, 'Les 2', '', 1, 1798020000000 FROM user`.replaceAll(
      "\n",
      " ",
    ),
  );
  await env.DB.exec(
    "INSERT INTO list_item SELECT 'lesson-1', id, CASE slug WHEN 'eten' THEN 1 ELSE 2 END FROM gesture WHERE slug IN ('eten', 'drinken')",
  );
  const response = await call("GET", "/api/lessons", { token });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  await matchesFile(await response.json(), "samples/lessons.json");
});
