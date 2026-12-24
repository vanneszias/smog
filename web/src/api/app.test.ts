import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import app, { openApiDocument } from "./app";

// These files are the contract with the apps. `bun run api:write` updates them.
const matchesFile = (value: unknown, file: string) =>
  expect(`${JSON.stringify(value, null, 2)}\n`).toMatchFileSnapshot(
    `../../../api/${file}`,
  );

test("openapi.json", () => matchesFile(openApiDocument(), "openapi.json"));

test.each([
  ["/api/health", 200, "health.json"],
  ["/api/gestures/hallo", 200, "gesture.json"],
  ["/api/gestures/bestaat-niet", 404, "not-found.json"],
])("%s answers %i", async (path, status, file) => {
  const response = await app.request(path, {}, env);
  expect(response.status).toBe(status);
  await matchesFile(await response.json(), `samples/${file}`);
});

test("uses the locale", async () => {
  const response = await app.request("/api/gestures/hallo?locale=en", {}, env);
  expect(await response.json()).toMatchObject({ name: "Hello" });
});

test("refuses an unknown locale", async () => {
  const response = await app.request("/api/gestures/hallo?locale=de", {}, env);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "invalid_request" });
});
