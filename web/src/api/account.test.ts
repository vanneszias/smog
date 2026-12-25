import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import { askCode, call, enterCode, matchesFile, signIn } from "./test-client";

afterEach(() => {
  vi.useRealTimers();
});

const count = async (query: string) =>
  (await env.DB.prepare(query).first<{ n: number }>())?.n;

test("a code signs in once, and makes the account the first time", async () => {
  const { response, mail, code } = await askCode(" New@Example.com ", "fr");
  expect(response.status).toBe(204);
  expect(mail).toContain("new@example.com");
  expect(mail).toContain("Connectez-vous avec ce code");

  const first = await enterCode("NEW@example.com", code, "fr");
  expect(first.status).toBe(200);
  expect(first.headers.get("Cache-Control")).toBe("no-store");
  expect(first.headers.has("Set-Cookie")).toBe(false);
  const answer = (await first.json()) as { token: string; user: object };
  expect(answer.user).toEqual({
    email: "new@example.com",
    locale: "fr",
    role: "user",
  });
  await matchesFile(
    { ...answer, token: "not-a-real-token" },
    "samples/signed-in.json",
  );

  const again = await enterCode("new@example.com", code);
  expect(again.status).toBe(400);
  await matchesFile(await again.json(), "samples/wrong-code.json");
});

test("signing in again finds the same account and keeps its language", async () => {
  const { code } = await askCode("same@example.com", "en");
  await enterCode("same@example.com", code, "en");
  const next = await askCode("same@example.com", "nl");
  expect(next.response.status).toBe(204);
  const response = await enterCode("same@example.com", next.code, "nl");
  expect(await response.json()).toMatchObject({ user: { locale: "en" } });
  expect(
    await count("SELECT count(*) n FROM user WHERE email = 'same@example.com'"),
  ).toBe(1);
});

test("a code stops after 5 minutes, after 3 wrong tries, and when there is a new one", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const late = await askCode("late@example.com");
  vi.setSystemTime(Date.now() + 5 * 60_000 + 1000);
  expect((await enterCode("late@example.com", late.code)).status).toBe(400);

  const { code } = await askCode("guess@example.com");
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 3; i++) {
    expect((await enterCode("guess@example.com", wrong)).status).toBe(400);
  }
  expect((await enterCode("guess@example.com", code)).status).toBe(400);

  const old = await askCode("twice@example.com");
  const fresh = await askCode("twice@example.com");
  if (old.code !== fresh.code) {
    expect((await enterCode("twice@example.com", old.code)).status).toBe(400);
  }
  expect((await enterCode("twice@example.com", fresh.code)).status).toBe(200);
});

test("the database never holds the code, and no address of a visitor", async () => {
  const { code } = await askCode("hash@example.com");
  const row = await env.DB.prepare(
    "SELECT value FROM verification WHERE identifier = 'sign-in-otp-hash@example.com'",
  ).first<{ value: string }>();
  const plainHash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(code),
  );
  expect(row?.value).toMatch(/^[0-9a-f]{64}:0$/);
  expect(row?.value).not.toContain(Buffer.from(plainHash).toString("hex"));

  await enterCode("hash@example.com", code);
  expect(
    await count("SELECT count(*) n FROM session WHERE ip_address <> ''"),
  ).toBe(0);
});

test("limits per email address, until 10 minutes later", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const ask = async (ip: string) =>
    (await askCode("many@example.com", "nl", ip)).response.status;
  const statuses = await Promise.all(
    [1, 2, 3, 4, 5, 6].map((i) => ask(`1.1.1.${i}`)),
  );
  expect(statuses.sort()).toEqual([204, 204, 204, 204, 204, 429]);
  vi.setSystemTime(Date.now() + 9 * 60_000);
  expect(await ask("2.2.2.2")).toBe(429);
  vi.setSystemTime(Date.now() + 61_000);
  expect(await ask("2.2.2.2")).toBe(204);

  const { code } = await askCode("tries@example.com");
  for (let i = 0; i < 10; i++) await enterCode("tries@example.com", "nope");
  expect((await enterCode("TRIES@example.com", code)).status).toBe(429);
});

test("limits per network, also when IPv6 gives a new address each time", async () => {
  let last = 0;
  for (let i = 0; i < 61; i++) {
    const ip = `2001:db8:1:2:${i}::1`;
    last = (await askCode(`p${i}@example.com`, "nl", ip)).response.status;
    if (i === 59) expect(last).toBe(204);
  }
  expect(last).toBe(429);
});

test.each([
  { email: "not an address", locale: "nl" },
  { email: "a@example.com", locale: "de" },
  {},
])("refuses %j", async (body) => {
  const response = await call("POST", "/api/sign-in/code", { body });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "invalid_request" });
});

test("refuses broken JSON and JSON without its type", async () => {
  const { default: app } = await import("./app");
  for (const headers of [{ "Content-Type": "application/json" }, undefined]) {
    const response = await app.request(
      "/api/sign-in/code",
      { method: "POST", body: "{", headers },
      env,
    );
    expect(response.status).toBe(400);
  }
});

test("only a token opens the API, never a cookie", async () => {
  const token = await signIn("cookie@example.com");
  expect((await call("GET", "/api/me", { token })).status).toBe(200);

  const nobody = await call("GET", "/api/me");
  expect(nobody.status).toBe(401);
  await matchesFile(await nobody.json(), "samples/signed-out.json");

  const cookie = `__Secure-better-auth.session_token=${encodeURIComponent(token)}`;
  const unsigned = token.split(".")[0]; // all that the database holds
  const wrong: Record<string, string>[] = [
    { Cookie: cookie },
    { Cookie: cookie, Authorization: "Bearer nonsense" },
    { Authorization: `Bearer ${unsigned}` },
  ];
  for (const headers of wrong) {
    expect((await call("GET", "/api/me", { headers })).status).toBe(401);
  }
});

test("a session gets longer when you use it", async () => {
  const token = await signIn("long@example.com");
  vi.useFakeTimers({ toFake: ["Date"] });
  const day = 24 * 60 * 60_000;
  for (let i = 0; i < 3; i++) {
    vi.setSystemTime(Date.now() + 60 * day);
    expect((await call("GET", "/api/me", { token })).status).toBe(200);
  }
  vi.setSystemTime(Date.now() + 91 * day);
  expect((await call("GET", "/api/me", { token })).status).toBe(401);
});

test("signing out stops this token only", async () => {
  const phone = await signIn("out@example.com");
  const tablet = await signIn("out@example.com");
  const response = await call("POST", "/api/sign-out", { token: phone });
  expect(response.status).toBe(204);
  expect((await call("GET", "/api/me", { token: phone })).status).toBe(401);
  expect((await call("GET", "/api/me", { token: tablet })).status).toBe(200);
});

test("changes the name and language, and never the role", async () => {
  const token = await signIn("someone@example.com");
  const response = await call("PATCH", "/api/me", {
    token,
    body: { name: " Alex ", locale: "en", role: "admin" },
  });
  const me = await response.json();
  expect(me).toEqual({
    email: "someone@example.com",
    name: "Alex",
    locale: "en",
    role: "user",
  });
  await matchesFile(me, "samples/me.json");

  const cleared = await call("PATCH", "/api/me", { token, body: { name: "" } });
  expect(await cleared.json()).not.toHaveProperty("name");
});

test("deleting an account takes everything along", async () => {
  const token = await signIn("gone@example.com");
  await call("POST", "/api/favorites", { token, body: { gestures: ["aap"] } });
  await call("POST", "/api/lists", { token, body: { name: "Weg" } });
  await askCode("gone@example.com"); // a code that still waits
  const before = await count("SELECT count(*) n FROM list_item");

  expect((await call("DELETE", "/api/me", { token })).status).toBe(204);
  expect((await call("GET", "/api/me", { token })).status).toBe(401);
  expect(await count("SELECT count(*) n FROM list_item")).toBe(
    (before ?? 0) - 1,
  );
  for (const query of [
    "SELECT count(*) n FROM user WHERE email = 'gone@example.com'",
    "SELECT count(*) n FROM verification WHERE identifier LIKE '%gone@example.com'",
    "SELECT count(*) n FROM session WHERE user_id NOT IN (SELECT id FROM user)",
    "SELECT count(*) n FROM list WHERE owner_id NOT IN (SELECT id FROM user)",
  ]) {
    expect(await count(query)).toBe(0);
  }
});

test("the last admin stays, also when two admins leave at once", async () => {
  const tokens = [
    await signIn("one@example.com"),
    await signIn("two@example.com"),
  ];
  await env.DB.exec(
    "UPDATE user SET role = 'admin' WHERE email IN ('one@example.com', 'two@example.com')",
  );
  const answers = await Promise.all(
    tokens.map((token) => call("DELETE", "/api/me", { token })),
  );
  expect(answers.map((a) => a.status).sort()).toEqual([204, 409]);
  const refused = answers.find((a) => a.status === 409);
  expect(await refused?.json()).toMatchObject({ code: "last_admin" });
  expect(await count("SELECT count(*) n FROM user WHERE role = 'admin'")).toBe(
    1,
  );
});

test("lessons go to an admin when the teacher leaves", async () => {
  const teacher = await signIn("teacher@example.com");
  await signIn("boss@example.com");
  await env.DB.exec(
    "UPDATE user SET role = 'admin' WHERE email = 'boss@example.com'",
  );
  await env.DB.exec(
    "INSERT INTO list (id, owner_id, name, for_teachers, updated_at) SELECT 'lesson-1', id, 'Les 1', 1, 0 FROM user WHERE email = 'teacher@example.com'",
  );
  await env.DB.exec(
    "INSERT INTO list (id, owner_id, name, updated_at) SELECT 'mine-1', id, 'Mine', 0 FROM user WHERE email = 'teacher@example.com'",
  );
  const gone = await call("DELETE", "/api/me", { token: teacher });
  expect(gone.status).toBe(204);
  const { results } = await env.DB.prepare(
    "SELECT list.id, user.role FROM list JOIN user ON user.id = owner_id WHERE list.id IN ('lesson-1', 'mine-1')",
  ).all();
  expect(results).toEqual([{ id: "lesson-1", role: "admin" }]);
});

test("deleting twice at once does not say you are the last admin", async () => {
  const token = await signIn("twice@example.com");
  const answers = await Promise.all(
    [1, 2, 3].map(() => call("DELETE", "/api/me", { token })),
  );
  expect(answers.map((a) => a.status).sort()).toEqual([204, 401, 401]);
});

test("a broken database puts no email address in the log or the answer", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await env.DB.exec("ALTER TABLE verification RENAME TO broken");
  const response = await enterCode("private@example.com", "123456");
  await env.DB.exec("ALTER TABLE broken RENAME TO verification");
  const lines = log.mock.calls.flat().map((x) => `${x} ${(x as Error)?.stack}`);
  log.mockRestore();
  expect(response.status).toBe(500);
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.join() + (await response.text())).not.toContain("private@");
});
