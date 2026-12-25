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

/** As few statements as fit. `onConflict` says what to do with a row that is there. */
export function insert(table: string, rows: Row[], onConflict: string) {
  const [first] = rows;
  if (!first) return "";
  const columns = Object.keys(first);
  const start = `INSERT INTO ${table} (${columns.join(", ")}) VALUES\n`;
  const end = `\nON CONFLICT ${onConflict};\n`;
  const statements: string[][] = [];
  let size = Infinity;
  for (const row of rows) {
    const values = columns.map((column) => {
      const value = row[column];
      if (value === undefined) throw new Error(`${table} has no ${column}`);
      return literal(value);
    });
    const line = `(${values.join(", ")})`;
    size += Buffer.byteLength(line) + 2;
    if (size > maxBytes) {
      statements.push([]);
      size = Buffer.byteLength(start + end + line);
    }
    statements.at(-1)?.push(line);
  }
  return statements.map((lines) => start + lines.join(",\n") + end).join("");
}
