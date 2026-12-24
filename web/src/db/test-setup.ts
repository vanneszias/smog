import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import seed from "./seed.sql?raw";

const { DB, TEST_MIGRATIONS } = env as Env & {
  TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};

await applyD1Migrations(DB, TEST_MIGRATIONS);
for (const statement of seed.split(/;\n/).filter((s) => s.trim())) {
  await DB.prepare(statement).run();
}
