// Moves the old data to the new database. See the README.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { compare, otherFiles, type Query, readExisting, toSql } from "./load";
import { readOptions } from "./options";
import { makePlan, once, tables } from "./plan";
import { readBackup, readPeople, Stop, Tally } from "./read";
import type { Row } from "./sql";

async function main() {
  const { values } = parseArgs({
    options: {
      backup: { type: "string" },
      users: { type: "string" },
      local: { type: "boolean" },
      "persist-to": { type: "string" },
      env: { type: "string" },
      check: { type: "boolean" },
      again: { type: "boolean" },
      mask: { type: "boolean" },
      real: { type: "boolean" },
      keep: { type: "string", multiple: true },
      out: { type: "string" },
    },
  });
  const options = readOptions(values);

  const out = resolve(values.out ?? join(import.meta.dirname, "out"));
  mkdirSync(out, { recursive: true, mode: 0o700 });
  const save = (name: string, text: string) => {
    const file = join(out, name);
    writeFileSync(file, text, { mode: 0o600 });
    return file;
  };

  /** Runs in `web/`, for its config. What it says can hold personal data, so that goes in a file. */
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
    const said = `${stdout}\n${stderr}`;
    const file = save("error.txt", said);
    const why = /no such (table|column)/.test(said)
      ? " Did you run the migrations?"
      : /constraint failed/.test(said)
        ? " The database refused a row."
        : "";
    throw new Stop(`Wrangler failed.${why} What it said is in ${file}.`);
  }
  const query: Query = (sql) =>
    (JSON.parse(d1("--command", sql.join("; "))) as { results: Row[] }[]).map(
      ({ results }) => results,
    );

  const problems = new Tally();
  const backup = readBackup(resolve(values.backup ?? ""), problems);
  const people = readPeople(readFileSync(values.users ?? "", "utf8"), problems);
  refuse(problems); // with a wrong shape the rest makes no sense

  const existing = readExisting(query);
  const plan = await makePlan(
    backup,
    people,
    existing,
    options.mask,
    values.again,
  );
  const old = Object.entries(backup).map(([table, rows]) =>
    Array.isArray(rows) ? `${table} ${rows.length}` : "",
  );
  console.log(`Old: ${old.filter(Boolean).join(", ")}`);
  console.log(options.mask ? "People are masked." : "People are REAL.");
  console.table(
    tables.map((table) => ({ table, toWrite: plan.rows[table].length })),
  );
  console.log(
    `guests ${plan.guests.length}, videos ${plan.playbackIds.length}`,
  );
  print("Good to know", plan.notes);
  if (values.again) {
    const counts = once.map((table) => `${table} ${plan.remove[table].length}`);
    console.log(`\nDeletes first: ${counts.join(", ")}`);
  }
  refuse(plan.problems);
  if (values.check) return console.log("\nOnly checked. Nothing is written.");

  for (const [name, lines] of Object.entries(otherFiles(plan))) {
    save(name, lines.map((line) => `${line}\n`).join(""));
  }
  d1("--file", save("import.sql", toSql(plan)));
  const { counts, brokenLinks } = compare(query, plan.rows);
  console.table(counts);
  if (brokenLinks || counts.some(({ wrong }) => wrong)) {
    throw new Stop(`The database is not right. ${brokenLinks} broken links.`);
  }
  console.log("Done. Every row is there, and no link is broken.");
}

function print(title: string, tally: Tally) {
  if (!tally.size) return;
  console.log(`\n${title}`);
  for (const [what, times] of tally) console.log(`  ${times} x ${what}`);
}

function refuse(problems: Tally) {
  if (!problems.size) return;
  print("Problems", problems);
  throw new Stop("\nNothing is written. Fix these first.");
}

await main().catch((error) => {
  const { name, code } = error as NodeJS.ErrnoException;
  console.error(
    error instanceof Stop
      ? error.message
      : `Stopped by an error we do not show, it can hold personal data: ${code ?? name}`,
  );
  process.exit(1);
});
