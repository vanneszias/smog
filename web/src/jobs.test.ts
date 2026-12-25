import { expect, test } from "vitest";
import config from "../wrangler.jsonc?raw";
import { jobs } from "./jobs";

test("every timer in wrangler.jsonc has a job, here and online", () => {
  const timers = [...config.matchAll(/"crons": (\[[^\]]*\])/g)].map(
    ([, list]) => JSON.parse(String(list)) as string[],
  );
  // Your own computer, staging and production.
  expect(timers).toEqual(Array(3).fill(Object.keys(jobs)));
});

test("no database or bucket of your own computer has a name from online", () => {
  const [local = "", online = ""] = config.split('"env": {');
  const namesIn = (text: string) =>
    [...text.matchAll(/"(?:database|bucket)_name": "([^"]+)"/g)].map(
      ([, name]) => name,
    );
  expect(namesIn(local)).toEqual(["smog-web-local", "smog-web-local"]);
  expect(namesIn(online)).toHaveLength(4);
  expect(namesIn(online)).not.toContain("smog-web-local");
});
