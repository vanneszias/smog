import { readFileSync } from "node:fs";
import { join } from "node:path";

// Reads the backup of the old database. A problem names a table and a field, never a value.

/** An error that is safe to show. Every other one can hold personal data. */
export class Stop extends Error {}

/** What we did not expect, and how often. */
export class Tally extends Map<string, number> {
  add(what: string, times = 1) {
    if (times) this.set(what, (this.get(what) ?? 0) + times);
  }
}

type Types = {
  text: string;
  number: number;
  yesno: boolean;
  texts: string[];
};
type Shape = Record<string, keyof Types | `${keyof Types}?`>;
type Row<S extends Shape> = {
  [K in keyof S as S[K] extends `${string}?` ? never : K]: Types[S[K] &
    keyof Types];
} & {
  [K in keyof S as S[K] extends `${string}?`
    ? K
    : never]?: S[K] extends `${infer T extends keyof Types}?`
    ? Types[T]
    : never;
};

const system = { _id: "text", _creationTime: "number" } as const;
const shapes = {
  users: {
    ...system,
    createdAt: "number",
    lastActiveAt: "number",
    email: "text?",
    guestId: "text?",
    workosId: "text?",
    role: "text?",
  },
  gestures: {
    ...system,
    name: "text",
    info: "text",
    concept: "texts",
    categoryIds: "texts",
    isActive: "yesno",
    lastUpdated: "number",
    playbackId: "text",
  },
  categories: { ...system, name: "text", isActive: "yesno" },
  sponsorships: {
    ...system,
    gestureId: "text",
    status: "text",
    molliePaymentId: "text?",
    paymentAmount: "number",
    createdAt: "number",
    updatedAt: "number",
    startDate: "number",
    endDate: "number",
    durationYears: "number",
    sponsorName: "text",
    overlayText: "text",
    hasLogo: "yesno?",
    overlayImageStorageId: "text?",
    sponsorEmail: "text",
    contactFullName: "text",
    contactCompany: "text?",
    invoiceRequested: "yesno?",
    invoiceName: "text?",
    invoiceEmail: "text?",
    invoiceVatNumber: "text?",
    originalVideoPlaybackId: "text",
    previewVideoPlaybackId: "text?",
    sponsoredVideoPlaybackId: "text?",
    reviewedAt: "number?",
    reviewedBy: "text?",
    rejectionReason: "text?",
    renewalReminderSentAt: "number?",
    reEditToken: "text?",
    reEditTokenExpiresAt: "number?",
  },
  gesture_lists: {
    ...system,
    ownerId: "text",
    name: "text",
    description: "text?",
    isDefaultFavorites: "yesno",
    visibility: "text",
    viewShareToken: "text?",
    editShareToken: "text?",
    allowSharedEditing: "yesno",
    createdAt: "number",
    updatedAt: "number",
  },
  gesture_list_items: {
    ...system,
    listId: "text",
    gestureId: "text",
    position: "number",
    createdAt: "number",
    addedBy: "text?",
  },
  user_favorites: {
    ...system,
    userId: "text",
    gestureId: "text",
    createdAt: "number",
  },
} as const satisfies Record<string, Shape>;

type Table = keyof typeof shapes;
export type Backup = { [T in Table]: Row<(typeof shapes)[T]>[] } & {
  /** When an admin marked a sponsorship as paid by hand, by its id. All we need of the old log. */
  paidByHand: Map<string, number>;
};
export type OldSponsorship = Backup["sponsorships"][number];

const isType = {
  text: (value: unknown) =>
    typeof value === "string" && !value.includes("\0") && value.isWellFormed(),
  number: (value: unknown) => Number.isFinite(value),
  yesno: (value: unknown) => typeof value === "boolean",
  texts: (value: unknown): boolean =>
    Array.isArray(value) && value.every(isType.text),
};

/** Without the text of a broken line: that can be anything. */
function readLines(folder: string, table: string, problems: Tally) {
  const lines = readFileSync(join(folder, table, "documents.jsonl"), "utf8");
  return lines.split("\n").flatMap((line, index) => {
    if (!line) return [];
    try {
      const row: unknown = JSON.parse(line);
      if (row && typeof row === "object")
        return [row as Record<string, unknown>];
    } catch {}
    problems.add(`${table}: line ${index + 1} is not JSON`);
    return [];
  });
}

function checkRow(
  table: string,
  shape: Shape,
  row: Record<string, unknown>,
  problems: Tally,
) {
  for (const field of Object.keys(row)) {
    if (!(field in shape)) problems.add(`${table}: unknown field ${field}`);
  }
  for (const [field, type] of Object.entries(shape)) {
    const value = row[field];
    if (value === undefined && type.endsWith("?")) continue;
    if (!isType[type.replace("?", "") as keyof Types](value)) {
      problems.add(`${table}: wrong ${field}`);
    }
  }
}

const byAge = (a: { _creationTime: number }, b: { _creationTime: number }) =>
  a._creationTime - b._creationTime;

/** Every table, oldest row first. */
export function readBackup(folder: string, problems: Tally): Backup {
  const tables = Object.entries(shapes).map(([table, shape]) => {
    const rows = readLines(folder, table, problems);
    for (const row of rows) checkRow(table, shape, row, problems);
    problems.add(
      `${table}: double _id`,
      rows.length - new Set(rows.map((row) => row._id)).size,
    );
    return [table, (rows as { _creationTime: number }[]).sort(byAge)];
  });
  const paidByHand = readLines(folder, "adminLogs", problems)
    .filter(({ action }) => action === "mark_paid_manually")
    .map(({ targetId, createdAt }) => [targetId, createdAt] as const);
  return { ...Object.fromEntries(tables), paidByHand: new Map(paidByHand) };
}

/** Rows of a CSV file. A value in quotes can hold commas, new lines and "". */
export function parseCsv(csv: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  const cell = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/y;
  const text = csv.replace(/^\uFEFF/, "").trimEnd();
  while (cell.lastIndex < text.length) {
    const found = cell.exec(text);
    if (!found) throw new Stop("The CSV file is broken.");
    const [, quoted, plain, end] = found;
    rows.at(-1)?.push(quoted?.replaceAll('""', '"') ?? plain ?? "");
    if (!end) break;
    if (end !== ",") rows.push([]);
    else if (cell.lastIndex === text.length) rows.at(-1)?.push("");
  }
  const [head = [], ...body] = rows;
  if (body.some((row) => row.length !== head.length)) {
    throw new Stop("The CSV file has a row that is too long or too short.");
  }
  return body.map((row) =>
    Object.fromEntries(head.map((name, index) => [name, row[index] ?? ""])),
  );
}

export type Person = { email: string; name: string };

/** The people of WorkOS, by their id there. */
export function readPeople(csv: string, problems: Tally): Map<string, Person> {
  const rows = parseCsv(csv);
  for (const column of ["ID", "Email", "First name", "Last name"]) {
    if (!(column in (rows[0] ?? {}))) problems.add(`CSV: no column ${column}`);
  }
  const people = new Map(
    rows.map((row) => [
      row.ID ?? "",
      {
        email: (row.Email ?? "").trim().toLowerCase(),
        name: `${row["First name"]} ${row["Last name"]}`.trim(),
      },
    ]),
  );
  problems.add("CSV: double ID", rows.length - people.size);
  return people;
}
