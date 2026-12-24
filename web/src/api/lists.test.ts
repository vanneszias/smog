import { env } from "cloudflare:workers";
import { beforeEach, expect, test } from "vitest";
import { call, matchesFile, signIn } from "./test-client";

type List = {
  id: string;
  gestures: string[];
  shareUrl?: string;
  updatedAt: string;
};
type Lists = { favorites: string[]; lists: List[] };

let token: string;
let other: string;
let person = 0;

beforeEach(async () => {
  person++;
  token = await signIn(`a${person}@example.com`);
  other = await signIn(`b${person}@example.com`);
});

const send = async (method: string, path: string, body?: unknown) => {
  const response = await call(method, path, { token, body });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
};
const lists = async () => (await send("GET", "/api/lists")).json as Lists;
const makeList = async (...gestures: string[]) => {
  const { json } = await send("POST", "/api/lists", { name: "Lijst" });
  for (const slug of gestures) {
    await send("PUT", `/api/lists/${json.id}/gestures/${slug}`);
  }
  return json.id as string;
};

test("favorites: newest first, twice is fine, unknown ones are skipped", async () => {
  await send("POST", "/api/favorites", { gestures: ["aap"] });
  const joined = await send("POST", "/api/favorites", {
    gestures: ["eten", "bestaat-niet", "aap", "slapen", "eten"],
  });
  expect(joined.status).toBe(204);
  expect((await lists()).favorites).toEqual(["eten", "slapen", "aap"]);

  await env.DB.exec("UPDATE gesture SET published = 0 WHERE slug = 'slapen'");
  expect((await lists()).favorites).toEqual(["eten", "aap"]);
  await env.DB.exec("UPDATE gesture SET published = 1 WHERE slug = 'slapen'");

  for (let i = 0; i < 2; i++) {
    expect((await send("DELETE", "/api/favorites/eten")).status).toBe(204);
  }
  expect(await lists()).toEqual({ favorites: ["slapen", "aap"], lists: [] });
});

test("a favorite that is hidden now is back when the gesture is", async () => {
  await env.DB.exec("UPDATE gesture SET published = 0 WHERE slug = 'eten'");
  await send("POST", "/api/favorites", { gestures: ["aap", "eten"] });
  expect((await lists()).favorites).toEqual(["aap"]);
  await env.DB.exec("UPDATE gesture SET published = 1 WHERE slug = 'eten'");
  expect((await lists()).favorites).toEqual(["aap", "eten"]);
});

test("a name the database cannot read is refused", async () => {
  const { status } = await send("POST", "/api/lists", { name: "\0Lijst" });
  expect(status).toBe(400);
});

test("the first two favorites at once make one list", async () => {
  await Promise.all(
    ["aap", "eten"].map((slug) =>
      send("POST", "/api/favorites", { gestures: [slug] }),
    ),
  );
  expect((await lists()).favorites.sort()).toEqual(["aap", "eten"]);
});

test("adds and removes a gesture, twice is fine", async () => {
  const id = await makeList("eten", "aap", "eten");
  const added = await send("PUT", `/api/lists/${id}/gestures/mama`);
  expect(added.json.gestures).toEqual(["eten", "aap", "mama"]);
  const same = await send("PUT", `/api/lists/${id}/gestures/mama`);
  expect(same.json).toEqual(added.json);
  for (let i = 0; i < 2; i++) {
    const removed = await send("DELETE", `/api/lists/${id}/gestures/aap`);
    expect(removed.json.gestures).toEqual(["eten", "mama"]);
  }
  const unknown = await send("PUT", `/api/lists/${id}/gestures/nope`);
  expect([unknown.status, unknown.json.code]).toEqual([404, "not_found"]);
});

test("the list with the newest change comes first", async () => {
  const first = await makeList("aap");
  const second = await makeList("aap");
  await env.DB.exec("UPDATE list SET updated_at = 1");
  await send("DELETE", `/api/lists/${first}/gestures/aap`);
  expect((await lists()).lists.map(({ id }) => id)).toEqual([first, second]);
});

test("changes the name, notes and order", async () => {
  const id = await makeList("aap", "eten", "mama");
  const { json } = await send("PATCH", `/api/lists/${id}`, {
    name: " Nieuw ",
    notes: "Voor thuis",
    gestures: ["mama", "aap", "eten"],
  });
  expect(json).toMatchObject({
    name: "Nieuw",
    notes: "Voor thuis",
    gestures: ["mama", "aap", "eten"],
  });
  const cleared = await send("PATCH", `/api/lists/${id}`, { notes: "" });
  expect(cleared.json).not.toHaveProperty("notes");
  expect(cleared.json).toMatchObject({ name: "Nieuw" });
});

test("an order that misses or adds a gesture changes nothing", async () => {
  const id = await makeList("aap", "eten");
  for (const gestures of [
    ["aap"],
    ["aap", "aap"],
    ["eten", "aap", "mama"],
    ["eten", "aap", "aap"],
    [],
  ]) {
    const { status, json } = await send("PATCH", `/api/lists/${id}`, {
      name: "Fout",
      gestures,
    });
    expect([status, json.code]).toEqual([409, "list_changed"]);
  }
  expect((await lists()).lists[0]).toMatchObject({
    name: "Lijst",
    gestures: ["aap", "eten"],
  });
});

test("a hidden gesture does not break a new order, and comes back", async () => {
  const id = await makeList("aap", "eten", "mama", "slapen");
  await env.DB.exec("UPDATE gesture SET published = 0 WHERE slug = 'eten'");
  const { json } = await send("PATCH", `/api/lists/${id}`, {
    gestures: ["slapen", "mama", "aap"],
  });
  expect(json.gestures).toEqual(["slapen", "mama", "aap"]);
  await env.DB.exec("UPDATE gesture SET published = 1 WHERE slug = 'eten'");
  expect((await lists()).lists[0]?.gestures).toEqual([
    "slapen",
    "eten",
    "mama",
    "aap",
  ]);
});

test("at most 100 lists, also with two requests at once", async () => {
  await send("POST", "/api/favorites", { gestures: ["aap"] }); // does not count
  await env.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 99)
     INSERT INTO list (id, owner_id, name, updated_at)
     SELECT 'full-' || i, (SELECT id FROM user WHERE email = ?), 'Vol', 1 FROM n`,
  )
    .bind(`a${person}@example.com`)
    .run();
  const answers = await Promise.all(
    ["Een", "Twee"].map((name) => send("POST", "/api/lists", { name })),
  );
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(answers.find(({ status }) => status === 409)?.json.code).toBe(
    "too_many_lists",
  );
  expect((await lists()).lists).toHaveLength(100);
});

test("at most 500 gestures in a list, also with two requests at once", async () => {
  const id = await makeList();
  await env.DB.batch([
    env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 499)
       INSERT INTO gesture (id, slug, published, updated_at) SELECT 'g' || i, 'g' || i, 0, 1 FROM n`,
    ),
    env.DB.prepare(
      "INSERT INTO list_item SELECT ?, id, 1 FROM gesture WHERE id GLOB 'g[0-9]*'",
    ).bind(id),
  ]);
  const answers = await Promise.all(
    ["aap", "eten"].map((slug) =>
      send("PUT", `/api/lists/${id}/gestures/${slug}`),
    ),
  );
  expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(answers.find(({ status }) => status === 409)?.json.code).toBe(
    "list_full",
  );
  await env.DB.exec("DELETE FROM gesture WHERE id GLOB 'g[0-9]*'");
});

test("a view link works for anyone until you stop sharing", async () => {
  const id = await makeList("aap", "eten");
  const { json } = await send("POST", `/api/lists/${id}/share`);
  expect(json.shareUrl).toMatch(/^http:\/\/localhost\/lists\/[\w-]{43}$/);
  const again = await send("POST", `/api/lists/${id}/share`);
  expect(again.json.shareUrl).toBe(json.shareUrl);

  const path = `/api/shared-lists/${json.shareUrl.split("/").pop()}`;
  const shared = await call("GET", path);
  expect(shared.headers.get("Cache-Control")).toBe("no-store");
  expect(await shared.json()).toEqual({
    name: "Lijst",
    gestures: ["aap", "eten"],
  });

  const stopped = await send("DELETE", `/api/lists/${id}/share`);
  expect(stopped.json).not.toHaveProperty("shareUrl");
  expect((await call("GET", path)).status).toBe(404);
  const fresh = await send("POST", `/api/lists/${id}/share`);
  expect(fresh.json.shareUrl).not.toBe(json.shareUrl);
});

test("nobody can see or change someone else's list, or favorites as a list", async () => {
  const mine = await makeList("aap");
  await send("POST", "/api/favorites", { gestures: ["aap"] });
  const favorites = await env.DB.prepare(
    "SELECT list.id FROM list JOIN user ON user.id = owner_id WHERE is_favorites = 1 AND email = ?",
  )
    .bind(`a${person}@example.com`)
    .first<{ id: string }>();
  const before = await lists();

  for (const [who, id] of [
    [other, mine],
    [token, favorites?.id],
  ] as const) {
    for (const [method, path, body] of [
      ["PATCH", "", { name: "Van mij" }],
      ["PATCH", "", { gestures: ["aap"] }],
      ["DELETE", ""],
      ["PUT", "/gestures/eten"],
      ["DELETE", "/gestures/aap"],
      ["POST", "/share"],
      ["DELETE", "/share"],
    ] as const) {
      const response = await call(method, `/api/lists/${id}${path}`, {
        token: who,
        body,
      });
      expect(response.status).toBe(404);
    }
  }
  expect(await lists()).toEqual(before);
  const theirs = await call("GET", "/api/lists", { token: other });
  expect(await theirs.json()).toEqual({ favorites: [], lists: [] });
});

test("every personal call needs a token", async () => {
  for (const [method, path] of [
    ["POST", "/api/sign-out"],
    ["PATCH", "/api/me"],
    ["DELETE", "/api/me"],
    ["GET", "/api/lists"],
    ["POST", "/api/lists"],
    ["POST", "/api/favorites"],
    ["DELETE", "/api/favorites/aap"],
    ["PATCH", "/api/lists/x"],
    ["DELETE", "/api/lists/x"],
    ["PUT", "/api/lists/x/gestures/aap"],
    ["DELETE", "/api/lists/x/gestures/aap"],
    ["POST", "/api/lists/x/share"],
    ["DELETE", "/api/lists/x/share"],
  ] as const) {
    const response = await call(method, path);
    expect([path, response.status]).toEqual([path, 401]);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  }
});

test.each([
  { name: "" },
  { name: "x".repeat(81) },
  { name: "x", notes: "x".repeat(281) },
])("refuses a list like %j", async (body) => {
  expect((await send("POST", "/api/lists", body)).status).toBe(400);
});

test("samples", async () => {
  await send("POST", "/api/favorites", { gestures: ["eten", "aap"] });
  await env.DB.batch(
    [
      `INSERT INTO list (id, owner_id, name, notes, share_token, updated_at)
       SELECT 'list-1', id, 'Eten en drinken', 'Voor aan tafel', 'not-a-real-link', 1798106400000 FROM user WHERE email = ?`,
      `INSERT INTO list (id, owner_id, name, updated_at)
       SELECT 'list-2', id, 'Nieuwe lijst', 1798020000000 FROM user WHERE email = ?`,
    ].map((query) => env.DB.prepare(query).bind(`a${person}@example.com`)),
  );
  await env.DB.exec(
    "INSERT INTO list_item SELECT 'list-1', id, CASE slug WHEN 'eten' THEN 1 ELSE 2 END FROM gesture WHERE slug IN ('eten', 'drinken')",
  );
  await matchesFile(await lists(), "samples/lists.json");
  // Already there, so nothing changes.
  const { json } = await send("PUT", "/api/lists/list-1/gestures/eten");
  await matchesFile(json, "samples/list.json");
  const shared = await call("GET", "/api/shared-lists/not-a-real-link");
  await matchesFile(await shared.json(), "samples/shared-list.json");
});
