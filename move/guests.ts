// Puts what guests saved in KV, from `guests.jsonl`. See the README. Only prints counts.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { readPlace } from "./options";
import type { Guest } from "./plan";
import { Stop } from "./read";
import { wrangler } from "./wrangler";

const year = 365 * 24 * 60 * 60; // in seconds. Then KV deletes it by itself.

/** What `wrangler kv bulk put` reads. */
export function toEntries(jsonl: string, mustBeMasked: boolean) {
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
  if (mustBeMasked && !isMasked) {
    throw new Stop(
      "guests.jsonl holds real names of lists. Run the import for staging first.",
    );
  }
  return [
    ...guests.map(({ id, favorites, lists }) => ({
      key: id,
      value: JSON.stringify({ favorites, lists }),
      expiration_ttl: year,
    })),
    // Until this is there, the server tells the apps to come back later. It stays.
    { key: "loaded", value: "yes" },
  ];
}

function main() {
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
  const entries = toEntries(jsonl, Boolean(values.env));

  const folder = mkdtempSync(join(tmpdir(), "smog-guests-")); // only for you
  try {
    const file = join(folder, "guests.json");
    writeFileSync(file, JSON.stringify(entries), { mode: 0o600 });
    const { ok, said } = wrangler([
      ...["kv", "bulk", "put", file, "--binding", "GUESTS"],
      ...where,
    ]);
    if (!ok) {
      const error = join(out, "error.txt");
      writeFileSync(error, said, { mode: 0o600 });
      throw new Stop(
        `Wrangler failed. What it said is in ${error}. You can run this again.`,
      );
    }
  } finally {
    rmSync(folder, { recursive: true });
  }
  console.log(`Done. ${entries.length - 1} guests are in KV, for one year.`);
}

if (import.meta.main) {
  try {
    main();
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
