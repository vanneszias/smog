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
