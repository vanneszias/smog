// D1 takes statements of at most 100 KB, and Wrangler cuts a file at every ";". So text
// with anything special in it is written in hex.

export type Value = string | number | null;
export type Row = Record<string, Value>;

const maxBytes = 90_000;
const isPlain = /^(?!.*--)[\p{L}\p{N} @._+:,()&!?=/-]*$/u;

export function literal(value: Value): string {
  if (value === null) return "NULL";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("Not a whole number");
    return String(value);
  }
  if (isPlain.test(value) && !value.includes("/*")) return `'${value}'`;
  return `CAST(x'${Buffer.from(value).toString("hex")}' AS TEXT)`;
}

/** As few statements as fit, each with `start` and `end` around its lines. */
function fill(start: string, lines: string[], end: string) {
  const statements: string[][] = [];
  let size = Infinity;
  for (const line of lines) {
    size += Buffer.byteLength(line) + 2;
    if (size > maxBytes) {
      statements.push([]);
      size = Buffer.byteLength(start + end + line);
    }
    statements.at(-1)?.push(line);
  }
  return statements.map((some) => start + some.join(",\n") + end).join("");
}

export function insert(table: string, rows: Row[], onConflict = "") {
  const columns = Object.keys(rows[0] ?? {});
  const lines = rows.map((row) => {
    const values = columns.map((column) => {
      const value = row[column];
      if (value === undefined) throw new Error(`${table} has no ${column}`);
      return literal(value);
    });
    return `(${values.join(", ")})`;
  });
  const start = `INSERT INTO ${table} (${columns.join(", ")}) VALUES\n`;
  return fill(start, lines, `${onConflict && `\n${onConflict}`};\n`);
}

export const remove = (table: string, ids: string[]) =>
  fill(`DELETE FROM ${table} WHERE id IN (\n`, ids.map(literal), "\n);\n");
