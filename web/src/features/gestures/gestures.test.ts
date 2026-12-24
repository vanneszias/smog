import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { getGesture, listGestures, searchGestures } from "./gestures";

const names = (gestures: { name: string }[]) => gestures.map((g) => g.name);

test("sorts by name in the asked language, with Dutch where it is missing", async () => {
  const { gestures } = await listGestures(env.DB, "fr");
  expect(names(gestures)).toEqual([
    "Drinken",
    "Mama",
    "Manger",
    "Pomme",
    "Singe",
    "Slapen",
  ]);
});

test("sorts categories by position, with Dutch where a name is missing", async () => {
  const { categories } = await listGestures(env.DB, "en");
  expect(names(categories)).toEqual([
    "actions",
    "animals",
    "personen",
    "food & kitchen",
  ]);
});

test("gives one gesture by slug or old id", async () => {
  const found = await getGesture(env.DB, "eten", "fr");
  expect(found?.gesture).toMatchObject({
    name: "Manger",
    categories: ["acties", "voeding-keuken"],
  });
  expect(found?.gesture).not.toHaveProperty("description");
  expect(names(found?.categories ?? [])).toEqual([
    "actions",
    "voeding & keuken",
  ]);
  expect(
    await getGesture(env.DB, "jd77nnnqwe24vyx004db0agjbs809w6t", "fr"),
  ).toEqual(found);
});

test("searches the asked language, and Dutch where it is missing", async () => {
  expect(names(await searchGestures(env.DB, "singe", "fr"))).toEqual(["Singe"]);
  expect(names(await searchGestures(env.DB, "slapen", "fr"))).toEqual([
    "Slapen",
  ]);
  expect(names(await searchGestures(env.DB, "animals", "en"))).toEqual([
    "Monkey",
  ]);
});

test("never shows an unpublished gesture, or a category without gestures", async () => {
  await env.DB.exec("UPDATE gesture SET published = 0 WHERE slug = 'aap'");
  const { gestures, categories } = await listGestures(env.DB, "nl");
  expect(names(gestures)).not.toContain("Aap");
  expect(names(categories)).not.toContain("dieren");
  expect(await getGesture(env.DB, "aap", "nl")).toBeUndefined();
  expect(await searchGestures(env.DB, "aap", "nl")).toEqual([]);
});
