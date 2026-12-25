import { expect, test } from "vitest";
import config from "../wrangler.jsonc?raw";
import { jobs } from "./jobs";

test("every timer in wrangler.jsonc has a job, here and on staging", () => {
  const timers = [...config.matchAll(/"crons": (\[[^\]]*\])/g)].map(
    ([, list]) => JSON.parse(String(list)) as string[],
  );
  expect(timers).toEqual([Object.keys(jobs), Object.keys(jobs)]);
});
