import type { Category, Gesture } from "./gestures";

// The numbers are in docs/rules.md. Keep them the same.
const WEIGHT = { name: 100, keyword: 50, category: 30, description: 10 };
const EXACT = 1000;
const STARTS_WITH = 500;
const WHOLE_WORD = 250;
const TYPO = 150;

const MAX_QUERY = 100;
const MAX_RESULTS = 50;

type Value = { weight: number; text: string };

/** Direct hits, best first. Then gestures that match with a typo. */
export function rankGestures(
  gestures: Gesture[],
  categories: Category[],
  query: string,
  locale: string,
): Gesture[] {
  const q = normalize(query.slice(0, MAX_QUERY));
  if (!q) return [];

  const categoryNames = new Map(categories.map((c) => [c.slug, c.name]));
  const all = gestures.map((gesture) => ({
    gesture,
    values: [
      { weight: WEIGHT.name, text: gesture.name },
      ...gesture.keywords.map((text) => ({ weight: WEIGHT.keyword, text })),
      ...gesture.categories.map((slug) => ({
        weight: WEIGHT.category,
        text: categoryNames.get(slug) ?? "",
      })),
      { weight: WEIGHT.description, text: gesture.description ?? "" },
    ].map(({ weight, text }) => ({ weight, text: normalize(text) })),
  }));

  const { compare } = new Intl.Collator(locale);
  const rank = (
    pool: typeof all,
    scoreOf: (values: Value[], q: string) => number,
  ) =>
    pool
      .map((item) => ({ ...item, score: scoreOf(item.values, q) }))
      .filter((item) => item.score > 0)
      .sort(
        (a, b) => b.score - a.score || compare(a.gesture.name, b.gesture.name),
      )
      .map((item) => item.gesture);

  const hits = rank(all, directScore);
  if (hits.length < 5 && q.length >= 3) {
    const rest = all.filter((item) => !hits.includes(item.gesture));
    hits.push(...rank(rest, typoScore));
  }
  return hits.slice(0, MAX_RESULTS);
}

/** Lowercase words without accents, with one space in between. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function directScore(values: Value[], q: string): number {
  const scores = values.map(({ weight, text }) => {
    if (text === q) return weight * EXACT;
    if (text.startsWith(q)) return weight * STARTS_WITH;
    return text.includes(` ${q}`) ? weight * WHOLE_WORD : 0;
  });
  return Math.max(...scores) || spreadScore(values, q);
}

/** The words may be in different places. The weakest place counts. */
function spreadScore(values: Value[], q: string): number {
  const weights = q
    .split(" ")
    .map(
      (word) =>
        values.find(({ text }) => ` ${text}`.includes(` ${word}`))?.weight ?? 0,
    );
  return Math.min(...weights) * WHOLE_WORD;
}

/** Compares with every value and each of its words, not with the description. */
function typoScore(values: Value[], q: string): number {
  const scores = values
    .filter(({ weight }) => weight !== WEIGHT.description)
    .flatMap(({ weight, text }) =>
      [text, ...text.split(" ")].map((part) => {
        const similarity =
          1 - distance(q, part) / Math.max(q.length, part.length);
        return similarity >= 0.6 ? weight * TYPO * similarity : 0;
      }),
    );
  return Math.max(...scores);
}

/** How many letters to add, remove, change or swap to get from a to b. */
function distance(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      const swapped = a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      row[j] = Math.min(
        at(last, j) + 1,
        at(row, j - 1) + 1,
        at(last, j - 1) + (same ? 0 : 1),
        swapped ? at(beforeLast, j - 2) + 1 : Infinity,
      );
    }
    beforeLast = last;
    last = row;
  }
  return at(last, b.length);
}

const at = (row: number[], index: number) => row[index] ?? Infinity;
