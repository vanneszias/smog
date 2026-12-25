import { expect, test } from "vitest";
import { appLinks } from "./app-links";

/** Like an iPhone: the first one that fits counts, and * is any text, also with a slash. */
const opens = (path: string) => {
  const first = appLinks.applinks.details[0]?.components.find((component) =>
    new RegExp(`^${component["/"].replaceAll("*", ".*")}$`).test(path),
  );
  return Boolean(first && !first.exclude);
};

test.each([
  ["/gestures/aap", true],
  ["/gestures/aap/notes", false],
  ["/gestures/aap/qr.svg", false],
  ["/gestures/aap/drawings/1", false],
  ["/lists/token", false], // the old app cannot show it
  ["/", false],
])("%s opens in the app: %s", (path, inApp) => {
  expect(opens(path)).toBe(inApp);
});
