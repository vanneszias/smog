import { env } from "cloudflare:workers";
import { createHash } from "node:crypto";
import { beforeAll, expect, test, vi } from "vitest";
import { call, matchesFile, signIn } from "./test-client";

const guestId = "guest_0123456789abcdef0123456789abcdef";
const guest = {
  favorites: ["aap", "slapen", "eten"], // the oldest first
  lists: [
    { name: "Aan tafel", notes: "Voor thuis", items: ["eten", "aap", "mama"] },
    { name: "Leeg", items: [] },
  ],
};
const save = (id: string, value: unknown) =>
  env.GUESTS.put(
    createHash("sha256").update(id).digest("hex"),
    JSON.stringify(value),
  );

/** Lists of a guest go to one account, so most tests need their own guest. */
let guests = 0;
const newGuest = async () => {
  const id = `guest_${++guests}`;
  await save(id, guest);
  return id;
};

const ask = (body: unknown, ip = "1.1.1.1") =>
  call("POST", "/api/guest", { body, headers: { "CF-Connecting-IP": ip } });
const copy = async (token: string, id: string) =>
  (await call("POST", "/api/guest/lists", { token, body: { guestId: id } }))
    .status;

type Lists = {
  favorites: string[];
  lists: { id: string; name: string; gestures: string[] }[];
};
const mine = async (token: string) =>
  (await (await call("GET", "/api/lists", { token })).json()) as Lists;
const publish = (slug: string, published: number) =>
  env.DB.prepare("UPDATE gesture SET published = ? WHERE slug = ?")
    .bind(published, slug)
    .run();

beforeAll(async () => {
  await save(guestId, guest);
  await env.GUESTS.put("loaded", "yes");
});

test("gives the same answer twice, favorites newest first", async () => {
  const first = await ask({ guestId });
  expect(first.status).toBe(200);
  expect(first.headers.get("Cache-Control")).toBe("no-store");
  const answer = await first.json();
  expect(answer).toEqual({
    favorites: ["eten", "slapen", "aap"],
    lists: [
      {
        name: "Aan tafel",
        notes: "Voor thuis",
        gestures: ["eten", "aap", "mama"],
      },
      { name: "Leeg", notes: "", gestures: [] },
    ],
  });
  expect(await (await ask({ guestId })).json()).toEqual(answer);
  await matchesFile(answer, "samples/guest.json");
});

test("an unknown guest has nothing", async () => {
  const response = await ask({ guestId: "guest_unknown" });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ favorites: [], lists: [] });
});

test("says to come back while the guests are not loaded", async () => {
  await env.GUESTS.delete("loaded");
  expect((await ask({ guestId: "guest_unknown" })).status).toBe(503);
  expect((await ask({ guestId })).status).toBe(200);
  await env.GUESTS.put("loaded", "yes");
});

test.each([
  {},
  { guestId: "" },
  { guestId: 1 },
  { guestId: "guest_é" },
  { guestId: `${guestId}\n` },
  { guestId: "x".repeat(101) },
])("refuses %j", async (body) => {
  expect((await ask(body)).status).toBe(400);
});

test("gives hidden gestures too, so they are back when we show them again", async () => {
  await publish("aap", 0);
  const { favorites, lists } = (await (await ask({ guestId })).json()) as Lists;
  expect(favorites).toEqual(["eten", "slapen", "aap"]);
  expect(lists[0]?.gestures).toEqual(["eten", "aap", "mama"]);

  // The app sends the favorites itself.
  const token = await signIn("hidden@example.com");
  await call("POST", "/api/favorites", {
    token,
    body: { gestures: favorites },
  });
  expect(await copy(token, await newGuest())).toBe(204);
  const before = await mine(token);
  expect(before.favorites).toEqual(["eten", "slapen"]);
  expect(before.lists[0]?.gestures).toEqual(["eten", "mama"]);
  await publish("aap", 1);
  const after = await mine(token);
  expect(after.favorites).toEqual(["eten", "slapen", "aap"]);
  expect(after.lists[0]?.gestures).toEqual(["eten", "aap", "mama"]);
});

test("60 per network in 10 minutes, and never a guest id in the log", async () => {
  const log = (["log", "warn", "error"] as const).map((name) =>
    vi.spyOn(console, name).mockImplementation(() => {}),
  );
  const answers = await Promise.all(
    Array.from({ length: 61 }, () => ask({ guestId }, "2.2.2.2")),
  );
  const refused = answers.filter(({ status }) => status !== 200);
  expect(refused.map(({ status }) => status)).toEqual([429]);
  expect(await refused[0]?.json()).toMatchObject({ code: "too_many" });
  expect((await ask({ guestId }, "3.3.3.3")).status).toBe(200);
  expect(JSON.stringify(log.map(({ mock }) => mock.calls))).not.toContain(
    guestId,
  );
  for (const spy of log) spy.mockRestore();
});

test("copies lists once, also at the same moment", async () => {
  const token = await signIn("copy@example.com");
  const id = await newGuest();
  const answers = await Promise.all([1, 2, 3, 4].map(() => copy(token, id)));
  expect(answers).toEqual([204, 204, 204, 204]);
  const { favorites, lists } = await mine(token);
  expect(favorites).toEqual([]);
  expect(lists).toMatchObject([
    {
      name: "Aan tafel",
      notes: "Voor thuis",
      gestures: ["eten", "aap", "mama"],
    },
    { name: "Leeg", gestures: [] },
  ]);
});

test("two people at the same moment: only one gets the lists", async () => {
  const tokens = [
    await signIn("one@example.com"),
    await signIn("two@example.com"),
  ];
  const id = await newGuest();
  const answers = await Promise.all(tokens.map((token) => copy(token, id)));
  expect(answers).toEqual([204, 204]);
  const found = await Promise.all(tokens.map(mine));
  expect(found.map(({ lists }) => lists.length).sort()).toEqual([0, 2]);
});

test("asking again never brings a list back, also for the next person", async () => {
  const token = await signIn("again@example.com");
  const next = await signIn("next@example.com");
  await call("POST", "/api/lists", { token: next, body: { name: "Mijn" } });
  const theirs = await mine(next);
  const id = await newGuest();
  await copy(token, id);
  const [table, empty] = (await mine(token)).lists;
  await call("DELETE", `/api/lists/${table?.id}/gestures/aap`, { token });
  const changed = await mine(token);
  expect(await copy(token, id)).toBe(204);
  expect(await mine(token)).toEqual(changed);

  await call("DELETE", `/api/lists/${table?.id}`, { token });
  await call("DELETE", `/api/lists/${empty?.id}`, { token });
  expect(await copy(token, id)).toBe(204);
  expect((await mine(token)).lists).toEqual([]);
  expect(await copy(next, id)).toBe(204);
  expect(await mine(next)).toEqual(theirs);
});

test("an account that used a guest can be deleted", async () => {
  const token = await signIn("gone@example.com");
  await copy(token, await newGuest());
  expect((await call("DELETE", "/api/me", { token })).status).toBe(204);
});

test("an account with 100 lists still gets them all", async () => {
  const token = await signIn("full@example.com");
  await env.DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100)
     INSERT INTO list (id, owner_id, name, updated_at)
     SELECT 'guest-full-' || i, (SELECT id FROM user WHERE email = 'full@example.com'), 'Vol', 1 FROM n`,
  ).run();
  expect(await copy(token, await newGuest())).toBe(204);
  expect((await mine(token)).lists).toHaveLength(102);
});

test("copying needs a token, and an unknown guest changes nothing", async () => {
  const response = await call("POST", "/api/guest/lists", {
    body: { guestId },
  });
  expect(response.status).toBe(401);
  const token = await signIn("unknown@example.com");
  expect(await copy(token, "guest_unknown")).toBe(404);
  expect(await mine(token)).toEqual({ favorites: [], lists: [] });
});
