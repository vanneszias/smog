// Moves the old data to the new database. See the README.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { compare, otherFiles, type Query, readExisting, toSql } from "./load";
import { readOptions } from "./options";
import { makePlan, tables } from "./plan";
import { readBackup, readPeople, Tally } from "./read";
import type { Row } from "./sql";

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    backup: { type: "string" },
    users: { type: "string" },
    local: { type: "boolean" },
    "persist-to": { type: "string" },
    env: { type: "string" },
    check: { type: "boolean" },
    mask: { type: "boolean" },
    real: { type: "boolean" },
    keep: { type: "string", multiple: true },
    out: { type: "string" },
  },
});
const read = readOptions(values);
const options = typeof read === "string" ? stop(read) : read;

const out = resolve(values.out ?? join(import.meta.dirname, "out"));
mkdirSync(out, { recursive: true, mode: 0o700 });
const save = (name: string, text: string) => {
  const file = join(out, name);
  writeFileSync(file, text, { mode: 0o600 });
  return file;
};

/** Runs in `web/`, for its config. An error can hold personal data, so it goes in a file. */
function d1(...action: string[]) {
  const web = join(import.meta.dirname, "../web");
  const { status, stdout, stderr } = spawnSync(
    join(web, "node_modules/.bin/wrangler"),
    [
      ...["d1", "execute", options.database, "--config", "wrangler.jsonc"],
      ...options.where,
      ...["--yes", "--json", ...action],
    ],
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
  if (status === 0) return stdout;
  const reason =
    /(UNIQUE|CHECK|NOT NULL|FOREIGN KEY) constraint failed(: [\w., ]+)?|no such (table|column): [\w.]+/;
  const file = save("error.txt", `${stdout}\n${stderr}`);
  stop(
    `Wrangler failed: ${reason.exec(stdout + stderr)?.[0] ?? "no known reason"}. All of it is in ${file}.`,
  );
}
const query: Query = (sql) =>
  (JSON.parse(d1("--command", sql.join("; "))) as { results: Row[] }[]).map(
    ({ results }) => results,
  );

function print(title: string, tally: Tally) {
  if (!tally.size) return;
  console.log(`\n${title}`);
  for (const [what, times] of tally) console.log(`  ${times} x ${what}`);
}

const problems = new Tally();
const backup = readBackup(resolve(values.backup ?? ""), problems);
const people = readPeople(readFileSync(values.users ?? "", "utf8"), problems);
// With a wrong shape the rest makes no sense.
if (!problems.size) {
  const plan = await makePlan(
    backup,
    people,
    readExisting(query),
    options.mask,
  );
  const old = Object.entries(backup).map(([table, rows]) =>
    Array.isArray(rows) ? `${table} ${rows.length}` : "",
  );
  console.log(`Old: ${old.filter(Boolean).join(", ")}`);
  console.log(options.mask ? "People are masked." : "People are REAL.");
  console.table(
    tables.map((table) => ({ table, rows: plan.rows[table].length })),
  );
  console.log(
    `guests ${plan.guests.length}, videos ${plan.playbackIds.length}`,
  );
  print("Good to know", plan.notes);
  for (const [what, times] of plan.problems) problems.add(what, times);

  if (!problems.size && !values.check) {
    for (const [name, lines] of Object.entries(otherFiles(plan))) {
      save(name, lines.map((line) => `${line}\n`).join(""));
    }
    d1("--file", save("import.sql", toSql(plan.rows)));
    const { counts, brokenLinks } = compare(query, plan.rows);
    console.table(counts);
    if (brokenLinks || counts.some(({ missing }) => missing)) {
      stop(`The counts are wrong. ${brokenLinks} broken links.`);
    }
    console.log("Done. Every row is there, and no link is broken.");
  }
}
print("Problems", problems);
if (problems.size) stop("\nNothing is written. Fix these first.");
if (values.check) console.log("\nOnly checked. Nothing is written.");
