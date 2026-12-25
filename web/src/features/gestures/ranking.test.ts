import { expect, test } from "vitest";
import type { Gesture } from "./gestures";
import { rankGestures } from "./ranking";

const make = (name: string, rest: Partial<Gesture> = {}): Gesture => ({
  slug: name.toLowerCase(),
  name,
  keywords: [],
  categories: [],
  videoUrl: "/videos/video.mp4",
  ...rest,
});

const search = (gestures: Gesture[], query: string) =>
  rankGestures(gestures, [{ slug: "dieren", name: "dieren" }], query, "nl").map(
    (g) => g.name,
  );

test("exact, then starts with, then a whole word", () => {
  const pool = ["Een hond", "Hondje", "Waakhond", "Hond"].map((n) => make(n));
  expect(search(pool, "hond").slice(0, 3)).toEqual([
    "Hond",
    "Hondje",
    "Een hond",
  ]);
});

test("name, then keyword, then category, then description", () => {
  const pool = [
    make("Iets", { description: "dieren" }),
    make("Kat", { categories: ["dieren"] }),
    make("Beest", { keywords: ["dieren"] }),
    make("Dieren"),
  ];
  expect(search(pool, "dieren")).toEqual(["Dieren", "Beest", "Kat", "Iets"]);
});

test("the score is weight times match", () => {
  // Keyword exact (50 x 1000) wins from name whole word (100 x 250).
  const pool = [make("Een bal"), make("Voetbal", { keywords: ["bal"] })];
  expect(search(pool, "bal")).toEqual(["Voetbal", "Een bal"]);
});

test("ignores accents, capitals and punctuation", () => {
  const pool = [make("Crème brûlée")];
  expect(search(pool, "CREME-brulee!")).toEqual(["Crème brûlée"]);
  expect(search([make("Creme")], "crème")).toEqual(["Creme"]);
});

test("equal scores go from A to Z", () => {
  const pool = ["Zus", "Één", "Aap"].map((n) => make(n, { keywords: ["x"] }));
  expect(search(pool, "x")).toEqual(["Aap", "Één", "Zus"]);
});

test("words may be in any order and place, the weakest place counts", () => {
  const pool = [
    make("Hond", { description: "een huisdier" }),
    make("Hond klein", { keywords: ["huisdier"] }),
    make("Kat", { description: "een huisdier" }),
  ];
  expect(search(pool, "huisdier hond")).toEqual(["Hond klein", "Hond"]);
});

test("finds a typo, after the direct hits", () => {
  const pool = [make("Hont"), make("Hond")];
  expect(search(pool, "hond")).toEqual(["Hond", "Hont"]);
  expect(search(pool, "hnod")).toEqual(["Hond"]);
});

test("a typo needs 3 characters and a similarity of 0.6", () => {
  expect(search([make("Bij")], "bj")).toEqual([]);
  expect(search([make("Bij")], "bjj")).toEqual(["Bij"]);
  expect(search([make("abcde")], "abcxy")).toEqual(["abcde"]); // 0.6
  expect(search([make("abcd")], "abxy")).toEqual([]); // 0.5
});

test("no typos with 5 direct hits, or in the description", () => {
  const direct = [1, 2, 3, 4, 5].map((n) => make(`Poes ${n}`));
  expect(search([...direct.slice(1), make("Poez")], "poes")).toContain("Poez");
  expect(search([...direct, make("Poez")], "poes")).not.toContain("Poez");
  expect(search([make("Kat", { description: "poez" })], "poes")).toEqual([]);
});

test("gives at most 50, reads at most 100 characters, and nothing for blank", () => {
  const pool = Array.from({ length: 60 }, (_, i) => make(`Bal ${i}`));
  expect(search(pool, "bal")).toHaveLength(50);
  expect(search([make("a".repeat(100))], "a".repeat(120))).toHaveLength(1);
  expect(search(pool, " ?! ")).toEqual([]);
});
