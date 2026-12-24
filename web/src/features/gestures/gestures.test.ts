import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { getGesture, listGestures } from "./gestures";

test("gives the text in the asked language", async () => {
  expect((await getGesture(env.DB, "hallo", "fr"))?.name).toBe("Bonjour");
});

test("falls back to Dutch", async () => {
  await env.DB.exec("DELETE FROM gesture_text WHERE locale = 'en'");
  expect((await getGesture(env.DB, "hallo", "en"))?.name).toBe("Hallo");
});

test("leaves out an empty description", async () => {
  await env.DB.exec("UPDATE gesture_text SET description = '', keywords = ''");
  const gesture = await getGesture(env.DB, "hallo", "nl");
  expect(gesture).not.toHaveProperty("description");
  expect(gesture?.keywords).toEqual([]);
});

test("hides an unpublished gesture", async () => {
  await env.DB.exec("UPDATE gesture SET published = 0");
  expect(await getGesture(env.DB, "hallo", "nl")).toBeUndefined();
  expect(await listGestures(env.DB)).toEqual([]);
});
