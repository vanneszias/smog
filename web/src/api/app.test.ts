import { env } from "cloudflare:workers";
import { beforeAll, expect, test } from "vitest";
import app, { openApiDocument } from "./app";
import { matchesFile } from "./test-client";

const get = (path: string, headers = {}) => app.request(path, { headers }, env);

// One gesture with a sponsor, for the samples.
beforeAll(() =>
  env.DB.exec(
    "INSERT INTO sponsorship (id, gesture_id, display_name, logo, status, starts_at, ends_at) SELECT 'sample', id, 'Bakkerij Jan', 'logos/not-a-real-logo', 'approved', 0, 9999999999999 FROM gesture WHERE slug = 'aap'",
  ),
);

test("openapi.json", () => matchesFile(openApiDocument(), "openapi.json"));

test.each([
  ["/api/health", 200, "health.json"],
  ["/api/gestures", 200, "gestures.json"],
  ["/api/gestures/aap", 200, "gesture.json"],
  ["/api/gestures/bestaat-niet", 404, "not-found.json"],
  ["/api/search?q=eten", 200, "search.json"],
])("%s answers %i", async (path, status, file) => {
  const response = await get(path);
  expect(response.status).toBe(status);
  await matchesFile(await response.json(), `samples/${file}`);
});

test("uses the locale", async () => {
  const response = await get("/api/gestures/aap?locale=en");
  expect(await response.json()).toMatchObject({ name: "Monkey" });
});

test("an old id gives the gesture with its slug", async () => {
  const response = await get("/api/gestures/jd71qh878rqbccj1adn3hzhxd9808mw0");
  expect(await response.json()).toMatchObject({ slug: "aap" });
});

test("a blank search finds nothing", async () => {
  for (const path of ["/api/search", "/api/search?q=%20"]) {
    expect(await (await get(path)).json()).toEqual({ gestures: [] });
  }
});

test("the list answers 304 when nothing changed", async () => {
  const first = await get("/api/gestures");
  const etag = first.headers.get("ETag") ?? "";
  expect(etag).toMatch(/^W\//);
  expect(first.headers.get("Cache-Control")).toBe("public, max-age=300");

  const same = await get("/api/gestures", { "If-None-Match": etag });
  expect(same.status).toBe(304);
  expect(await same.text()).toBe("");

  const other = await get("/api/gestures?locale=fr", { "If-None-Match": etag });
  expect(other.status).toBe(200);
});

test.each(["/api/gestures", "/api/gestures/aap", "/api/search"])(
  "%s refuses an unknown locale",
  async (path) => {
    const response = await get(`${path}?locale=de`);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "invalid_request" });
  },
);
