import { spawnSync } from "node:child_process";
import { join } from "node:path";

const web = join(import.meta.dirname, "../web");

/** Runs in `web/`, for its config. What it says can hold personal data, so never print that. */
export function wrangler(args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    join(web, "node_modules/.bin/wrangler"),
    [...args, "--config", "wrangler.jsonc"],
    {
      cwd: web,
      encoding: "utf8",
      maxBuffer: 1024 ** 3,
      env: {
        ...process.env,
        WRANGLER_WRITE_LOGS: "false", // they would hold everyone's email
        WRANGLER_SEND_METRICS: "false",
        FORCE_COLOR: "0",
      },
    },
  );
  return { ok: status === 0, stdout, said: `${stdout}\n${stderr}` };
}
