// Puts what guests saved in KV, from `guests.jsonl`. See the README. Only prints counts.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import { parseArgs } from "node:util";
import { readPlace } from "./options";
import type { Guest } from "./plan";
import { Stop } from "./read";
import { wrangler } from "./wrangler";

const year = 365 * 24 * 60 * 60; // in seconds. Then KV deletes it by itself.

/** What `wrangler kv bulk put` reads. */
export type Entry = { key: string; value: string; expiration?: number };

/** What `wrangler kv key list` gives. */
type Found = { name: string; expiration?: number };

type Kv = {
  put: (entries: Entry[]) => void;
  list: () => Found[];
  wait: (seconds: number) => Promise<unknown>;
};

export function toEntries(
  jsonl: string,
  env?: string,
  now = Date.now(),
): Entry[] {
  const guests = jsonl
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Guest);
  if (!guests.length) throw new Stop("guests.jsonl is empty.");
  if (guests.some(({ id }) => !/^[0-9a-f]{64}$/.test(id))) {
    throw new Stop("guests.jsonl has an id that is not a SHA-256.");
  }
  const lists = guests.flatMap((guest) => guest.lists);
  const isMasked = lists.every((l) => /^Lijst \d+$/.test(l.name) && !l.notes);
  if (env === "production" && isMasked) {
    throw new Stop(
      "guests.jsonl is masked. Run the import for production first.",
    );
  }
  if (env === "staging" && !isMasked) {
    throw new Stop(
      "guests.jsonl holds real names of lists. Run the import for staging first.",
    );
  }
  return guests.map(({ id, favorites, lists }) => ({
    key: id,
    value: JSON.stringify({ favorites, lists }),
    expiration: Math.floor(now / 1000) + year,
  }));
}

/**
 * Wrangler does not say when a key did not arrive, so we look ourselves. A new key can
 * take a minute to show up in the list. Gives the names of all keys.
 */
async function putAll(kv: Kv, entries: Entry[]) {
  kv.put(entries);
  for (let tries = 0; ; tries++) {
    const found = new Map(
      kv.list().map(({ name, expiration = 0 }) => [name, expiration]),
    );
    // A key of an earlier load ends too soon.
    const missing = entries.filter(
      ({ key, expiration = 0 }) =>
        (found.get(key) ?? -Infinity) < expiration - 60,
    );
    if (!missing.length) return found;
    const count = `${missing.length} of ${entries.length}`;
    if (tries === 6) {
      throw new Stop(`${count} keys did not arrive. Run this again.`);
    }
    console.log(
      `${count} keys are not there yet. Writing them again, then 20 seconds.`,
    );
    kv.put(missing);
    await kv.wait(20);
  }
}

/** Writes the guests. Only when all are there it writes `loaded`, and that stays. */
export async function load(kv: Kv, guests: Entry[], isLocal: boolean) {
  const found = await putAll(kv, guests);
  if (found.has("loaded")) return;
  if (!isLocal) {
    // KV remembers for a minute that a guest was not there.
    console.log(
      "All guests are there. Waiting 2 minutes, so everyone sees them.",
    );
    await kv.wait(120);
  }
  // Until this is there, the server tells the apps to come back later.
  await putAll(kv, [{ key: "loaded", value: "yes" }]);
}

async function main() {
  const { values } = parseArgs({
    options: {
      local: { type: "boolean" },
      "persist-to": { type: "string" },
      env: { type: "string" },
      out: { type: "string" },
    },
  });
  const { where } = readPlace(values);
  const out = resolve(values.out ?? join(import.meta.dirname, "out"));
  const jsonl = readFileSync(join(out, "guests.jsonl"), "utf8");
  const guests = toEntries(jsonl, values.env);

  const folder = mkdtempSync(join(tmpdir(), "smog-guests-")); // only for you
  try {
    const file = join(folder, "guests.json");
    const run = (...action: string[]) => {
      const { ok, stdout, said } = wrangler([
        ...["kv", ...action, "--binding", "GUESTS"],
        ...where,
      ]);
      if (ok) return stdout;
      const error = join(out, "error.txt");
      writeFileSync(error, said, { mode: 0o600 });
      throw new Stop(
        `Wrangler failed. What it said is in ${error}. You can run this again.`,
      );
    };
    const kv: Kv = {
      put(entries) {
        writeFileSync(file, JSON.stringify(entries), { mode: 0o600 });
        run("bulk", "put", file);
      },
      list: () => JSON.parse(run("key", "list")),
      wait: (seconds) => setTimeout(seconds * 1000),
    };
    await load(kv, guests, Boolean(values.local));
  } finally {
    rmSync(folder, { recursive: true });
  }
  console.log(`Done. ${guests.length} guests are in KV, for one year.`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    const { name, code } = error as NodeJS.ErrnoException;
    console.error(
      error instanceof Stop
        ? error.message
        : `Stopped by an error we do not show, it can hold personal data: ${code ?? name}`,
    );
    process.exit(1);
  }
}
