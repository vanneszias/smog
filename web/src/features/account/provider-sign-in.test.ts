import { env } from "cloudflare:workers";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { call, signIn } from "../../api/test-client";
import { deleteUser } from "../admin/users";
import { findUser } from "./account";
import { readyProviders } from "./provider";
import { endTrip } from "./provider-sign-in";
import type { Provider } from "./rules";
import {
  agree,
  comeBack,
  fake,
  here,
  otherKey,
  signInWith,
  start,
  startProviders,
} from "./test-provider";

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  await env.DB.batch(
    ["user", "verification"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
  );
  startProviders();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  // Whatever went wrong: nothing secret in the log.
  const lines = logged.mock.calls
    .flat()
    .map((x: unknown) => `${x} ${(x as Error)?.stack} ${JSON.stringify(x)}`)
    .join();
  expect(lines).not.toMatch(/code-|-secret|PRIVATE|eyJ|@example/);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const users = async () =>
  (
    await env.DB.prepare(
      "SELECT id, email, name, locale, role, email_verified FROM user ORDER BY email",
    ).all()
  ).results;
const accounts = async () =>
  (await env.DB.prepare("SELECT * FROM account ORDER BY account_id").all())
    .results;
const whoIs = async (cookie = "") =>
  (await findUser(new Headers({ cookie }))).user;

const addUser = (id: string, email: string, name = "") =>
  env.DB.prepare(
    "INSERT INTO user (id, name, email, email_verified, role, created_at, updated_at) VALUES (?1, ?2, ?3, 1, 'teacher', 0, 0)",
  )
    .bind(id, name, email)
    .run();

const both: Provider[] = ["google", "apple"];

test("Google: goes there with everything it needs, and signs in", async () => {
  const trip = await start("google", { locale: "fr", back: "/my-lists?a=1" });
  const asked = Object.fromEntries(trip.location.searchParams);
  expect(trip.location.origin).toBe("https://accounts.google.com");
  expect(asked).toMatchObject({
    client_id: "google-client",
    redirect_uri: `${here}/sign-in/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  expect(asked.nonce).toMatch(/^[0-9a-f]{64}$/);
  expect(trip.setCookie).toMatch(
    /^__Host-sign-in=site\.[\w-]{43}; Path=\/; .*Secure; HttpOnly; SameSite=Lax$/,
  );

  const answer = agree(trip, {
    sub: "g1",
    email: "New@Example.com",
    name: " Alex\nPeeters ",
  });
  const back = await comeBack("google", trip.cookie, answer);
  expect(back).toMatchObject({
    status: 303,
    location: `${here}/my-lists?a=1`,
  });
  expect(await whoIs(back.session)).toMatchObject({
    email: "new@example.com",
    name: "Alex Peeters",
    locale: "fr",
    role: "user",
  });
  const [account] = await accounts();
  expect(account).toMatchObject({ provider_id: "google", account_id: "g1" });
  expect(JSON.stringify(account)).not.toContain("-secret");
});

test("Apple: comes back with a POST, a name only once, and we keep its token encrypted", async () => {
  const trip = await start("apple");
  expect(Object.fromEntries(trip.location.searchParams)).toMatchObject({
    client_id: "be.zias.smog.web",
    redirect_uri: `${here}/sign-in/apple/callback`,
    response_mode: "form_post",
    scope: "name email",
  });
  expect(trip.setCookie).toContain("SameSite=None");
  const claims = { sub: "a1", email: "x1@privaterelay.appleid.com" };
  const answer = agree(trip, claims, {
    user: {
      name: { firstName: "Noor", lastName: "Maes" },
      email: "someone-else@example.com", // the browser sends this, so we never use it
    },
  });
  const back = await comeBack("apple", trip.cookie, answer);
  expect(back.location).toBe(`${here}/favorites`);
  expect(await whoIs(back.session)).toMatchObject({
    email: "x1@privaterelay.appleid.com",
    name: "Noor Maes",
  });
  const [account] = await accounts();
  expect(account?.refresh_token).toBeTruthy();
  expect(JSON.stringify(account)).not.toContain("refresh-secret");

  await signInWith("apple", claims);
  expect(await users()).toHaveLength(1);
  expect(await users()).toMatchObject([{ name: "Noor Maes" }]);
});

test.each(both)("%s: finds an account that is there already", async (p) => {
  await addUser("old", "k7@privaterelay.appleid.com", "Own Name");
  const { session } = await signInWith(
    p,
    {
      sub: "x",
      email: "K7@privaterelay.appleid.com",
      name: "Other",
      hd: "privaterelay.appleid.com", // only Google looks at this
    },
    { user: { name: { firstName: "Other", lastName: "Name" } }, locale: "en" },
  );
  expect(await whoIs(session)).toMatchObject({
    id: "old",
    name: "Own Name",
    role: "teacher",
    locale: "nl",
  });
  expect(await users()).toHaveLength(1);
});

test("Google opens the account of a teacher only when the address is surely still theirs", async () => {
  await addUser("school", "boss@school.example");
  await addUser("gmail", "boss@gmail.com");
  const old = { sub: "x", email: "boss@school.example" };
  const refused = await signInWith("google", old);
  expect(refused.location).toContain("error=no_email");
  expect(refused.session).toBeUndefined();
  expect(await accounts()).toHaveLength(0);

  const bySchool = await signInWith("google", { ...old, hd: "school.example" });
  expect((await whoIs(bySchool.session))?.id).toBe("school");
  const gmail = { sub: "y", email: "boss@gmail.com" };
  const byGmail = await signInWith("google", gmail);
  expect((await whoIs(byGmail.session))?.id).toBe("gmail");

  // Someone without a role just gets in.
  await env.DB.exec("DELETE FROM account");
  await env.DB.exec("UPDATE user SET role = 'user'");
  const byUser = await signInWith("google", old);
  expect((await whoIs(byUser.session))?.id).toBe("school");
});

test("a known id wins over another email address, and needs none", async () => {
  await signInWith("google", { sub: "g1", email: "first@example.com" });
  await addUser("other", "second@example.com");
  for (const claims of [
    { email: "second@example.com" },
    { email: "third@example.com" },
    { email: undefined },
    { email: "second@example.com", email_verified: false },
  ]) {
    const { session } = await signInWith("google", { sub: "g1", ...claims });
    expect((await whoIs(session))?.email).toBe("first@example.com");
  }
  expect(await users()).toHaveLength(2);
});

test.each(both)("%s: no checked email address, no account", async (p) => {
  await addUser("old", "victim@example.com");
  for (const claims of [
    { email: "victim@example.com", email_verified: false },
    { email: "victim@example.com", email_verified: "false" },
    { email: "victim@example.com", email_verified: undefined },
    { email: undefined },
  ]) {
    const back = await signInWith(p, { sub: "x", ...claims });
    expect(back.location).toBe(
      `${here}/sign-in?error=no_email&back=%2Ffavorites`,
    );
    expect(back.session).toBeUndefined();
  }
  expect(await users()).toHaveLength(1);
  expect(await accounts()).toHaveLength(0);
});

const now = () => Math.floor(Date.now() / 1000);

test.each(both)("%s: refuses an id token that is not right", async (p) => {
  const person = { sub: "x", email: "a@example.com" };
  for (const wrong of [
    { nonce: "other" },
    { nonce: undefined },
    { aud: "another-app" },
    { iss: "https://evil.example" },
    { exp: now() - 60, iat: now() - 3000 },
    { iat: now() - 2 * 3600 },
    { sub: undefined },
  ]) {
    const back = await signInWith(p, { ...person, ...wrong });
    expect(back.location).toContain("/sign-in?error=failed");
    expect(back.session).toBeUndefined();
  }
  const forged = await signInWith(p, person, { key: otherKey });
  expect(forged.location).toContain("error=failed");
  expect(await users()).toHaveLength(0);
});

test.each(both)("%s: only the browser that started can finish", async (p) => {
  const mine = await start(p);
  const theirs = await start(p);
  const answer = agree(theirs, { sub: "evil", email: "evil@example.com" });
  for (const cookie of ["", mine.cookie, "__Host-sign-in="]) {
    const back = await comeBack(p, cookie, answer);
    expect(back.location).toBe(`${here}/sign-in?error=failed`);
  }
  // A state and a cookie that someone made up.
  const made = await comeBack(p, "__Host-sign-in=site.x", {
    ...answer,
    state: "site.x",
  });
  expect(made.location).toContain("error=failed");
  // The other provider cannot finish it either.
  const other = p === "google" ? "apple" : "google";
  const crossed = await comeBack(other, theirs.cookie, answer);
  expect(crossed.location).toContain("error=failed");
  expect(await users()).toHaveLength(0);
});

test.each(both)("%s: coming back twice works once", async (p) => {
  const trip = await start(p);
  const answer = agree(trip, { sub: "x", email: "a@example.com" });
  const answers = await Promise.all(
    [1, 2].map(() => comeBack(p, trip.cookie, answer)),
  );
  expect(answers.filter((a) => a.session)).toHaveLength(1);
  expect((await comeBack(p, trip.cookie, answer)).session).toBeUndefined();
});

test("an old try does not break a newer one", async () => {
  const first = await start("google");
  const second = await start("google");
  const person = { sub: "x", email: "a@example.com" };
  // The browser only has the cookie of the second one now.
  const url = `${here}/sign-in/google/callback?${new URLSearchParams(agree(first, person))}`;
  const old = await endTrip(
    new Request(url, { headers: { Cookie: second.cookie } }),
    "google",
  );
  expect(old.headers.get("Location")).toContain("error=failed");
  expect(old.headers.has("Set-Cookie")).toBe(false);
  const back = await comeBack("google", second.cookie, agree(second, person));
  expect(back.session).toBeTruthy();
});

test("a provider that never answers ends in an error", async () => {
  const trip = await start("google");
  const answer = agree(trip, { sub: "x", email: "a@example.com" });
  vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
  const realSetTimeout = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    run: () => void,
    ms?: number,
  ) => realSetTimeout(run, ms === 10_000 ? 50 : ms)) as typeof setTimeout);
  const back = await comeBack("google", trip.cookie, answer);
  expect(back.location).toContain("error=failed");
});

test("too late is too late", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const trip = await start("google");
  vi.setSystemTime(Date.now() + 16 * 60_000);
  const answer = agree(trip, { sub: "x", email: "a@example.com" });
  const back = await comeBack("google", trip.cookie, answer);
  expect(back.location).toContain("error=failed");
});

test("two devices at the same moment make one account", async () => {
  const claims = { sub: "x", email: "new@example.com" };
  const trips = await Promise.all([1, 2, 3].map(() => start("apple")));
  const answers = await Promise.all(
    trips.map((trip) => comeBack("apple", trip.cookie, agree(trip, claims))),
  );
  const ids = await Promise.all(
    answers.map(async ({ session }) => (await whoIs(session))?.id),
  );
  expect(ids[0]).toBeTruthy();
  expect(new Set(ids).size).toBe(1);
  expect(await users()).toHaveLength(1);
  expect(await accounts()).toHaveLength(1);
});

test("stopping halfway goes back with a word about it", async () => {
  for (const [p, error] of [
    ["google", "access_denied"],
    ["apple", "user_cancelled_authorize"],
  ] as const) {
    const site = await start(p, { back: "/my-lists" });
    const back = await comeBack(p, site.cookie, { error, state: site.state });
    expect(back.location).toBe(
      `${here}/sign-in?error=cancelled&back=%2Fmy-lists`,
    );
    const app = await start(p, { challenge: "a".repeat(43) });
    const toApp = await comeBack(p, app.cookie, { error, state: app.state });
    expect(toApp.location).toBe("smog://sign-in?error=cancelled");
  }
});

test.each([
  "https://evil.example/",
  "//evil.example",
  "/\\evil.example",
  "javascript:alert(1)",
])("never goes on to %s", async (back) => {
  const { location } = await signInWith(
    "google",
    { sub: "x", email: "a@example.com" },
    { back },
  );
  expect(location).toBe(`${here}/`);
});

test("without its keys a provider is not there, and the rest works", async () => {
  expect(readyProviders()).toEqual(["google", "apple"]);
  Object.assign(env, { APPLE_PRIVATE_KEY: undefined });
  expect(readyProviders()).toEqual(["google"]);
  Object.assign(env, { GOOGLE_CLIENT_ID: "" });
  expect(readyProviders()).toEqual([]);

  const site = await start("google");
  expect(site.location.href).toContain("/sign-in?error=failed");
  const app = await start("apple", { challenge: "a".repeat(43) });
  expect(app.location.href).toBe("smog://sign-in?error=failed");
  expect(await signIn("code@example.com")).toBeTruthy();
});

test("at most 60 starts per network in 10 minutes", async () => {
  const ip = "2001:db8:1:2::1";
  for (let i = 0; i < 60; i++) {
    expect((await start("google", { ip })).state).toBeTruthy();
  }
  const last = await start("google", { ip });
  expect(last.location.href).toContain("/sign-in?error=too_many");
});

// The apps

const verifier = "v".repeat(43);
const challenge = createHash("sha256").update(verifier).digest("base64url");
const swap = (code: string, secret = verifier, ip = "1.1.1.1") =>
  call("POST", "/api/sign-in/app", {
    body: { code, verifier: secret },
    headers: { "CF-Connecting-IP": ip },
  });

async function getAppCode(provider: Provider, claims?: object) {
  const trip = await start(provider, { challenge, locale: "en" });
  const back = await comeBack(
    provider,
    trip.cookie,
    agree(trip, { sub: "x", email: "app@example.com", ...claims }),
  );
  expect(back.session).toBeUndefined(); // the browser itself is not signed in
  return new URL(back.location);
}

test.each(both)("%s: an app gets a code, and swaps it once", async (p) => {
  const link = await getAppCode(p);
  expect(link.href).toMatch(/^smog:\/\/sign-in\?code=[\w-]{43}$/);
  const code = link.searchParams.get("code") ?? "";
  const { results } = await env.DB.prepare("SELECT * FROM verification").all();
  expect(JSON.stringify(results)).not.toContain(code);

  const answers = await Promise.all([swap(code), swap(code)]);
  expect(answers.map((a) => a.status).sort()).toEqual([200, 400]);
  const good = answers.find((a) => a.status === 200);
  expect(good?.headers.has("Set-Cookie")).toBe(false);
  const body = (await good?.json()) as { token: string; user: object };
  expect(body.user).toEqual({
    email: "app@example.com",
    locale: "en",
    role: "user",
  });
  const me = await call("GET", "/api/me", { token: body.token });
  expect(await me.json()).toEqual(body.user);

  const again = await swap(code);
  expect(again.status).toBe(400);
  expect(await again.json()).toMatchObject({ code: "wrong_code" });
});

test("a code needs the right verifier, within 2 minutes, and a user", async () => {
  const codeOf = async () =>
    (await getAppCode("google")).searchParams.get("code") ?? "";

  const stolen = await codeOf();
  expect((await swap(stolen, "w".repeat(43))).status).toBe(400);
  expect((await swap(stolen)).status).toBe(400); // it is used up

  const orphan = await codeOf();
  await env.DB.exec("DELETE FROM user");
  expect((await swap(orphan)).status).toBe(400);

  vi.useFakeTimers({ toFake: ["Date"] });
  const late = await codeOf();
  vi.setSystemTime(Date.now() + 2 * 60_000 + 1000);
  expect((await swap(late)).status).toBe(400);
});

test("an app always gets an answer", async () => {
  for (const wrong of ["", "short", `${"a".repeat(42)}=`, "a".repeat(44)]) {
    const { location } = await start("google", { challenge: wrong });
    expect(location.href).toBe("smog://sign-in?error=failed");
  }
  const noEmail = await getAppCode("apple", { email: undefined });
  expect(noEmail.href).toBe("smog://sign-in?error=failed");
  // The cookie is lost, but the state still says it was an app.
  const trip = await start("google", { challenge });
  const lost = await comeBack("google", "", { state: trip.state, code: "x" });
  expect(lost.location).toBe("smog://sign-in?error=failed");
});

test("an app can try 60 codes per network", async () => {
  for (let i = 0; i < 60; i++) {
    expect((await swap("nope", verifier, "9.9.9.9")).status).toBe(400);
  }
  expect((await swap("nope", verifier, "9.9.9.9")).status).toBe(429);
});

// Deleting an account

const revoked = () =>
  fake.calls
    .filter(({ url }) => url.endsWith("/revoke"))
    .map(({ form }) => `${form.client_id} ${form.token}`);

test("Apple hears it when an account goes, also when an admin does it", async () => {
  const code = (await getAppCode("apple")).searchParams.get("code") ?? "";
  const { token } = (await (await swap(code)).json()) as { token: string };
  expect((await call("DELETE", "/api/me", { token })).status).toBe(204);
  expect(revoked()).toEqual(["be.zias.smog.web refresh-secret"]);

  await signInWith("apple", { sub: "y", email: "y@example.com" });
  const [user] = await users();
  await deleteUser(env.DB, "admin", String(user?.id));
  expect(revoked()).toHaveLength(2);
  expect(await users()).toHaveLength(0);
  expect(await accounts()).toHaveLength(0);
});

test("a problem at Apple never stops it", async () => {
  const problems = [
    () => Object.assign(fake, { revokeStatus: 400 }),
    () => Object.assign(env, { APPLE_PRIVATE_KEY: undefined }),
    () => vi.mocked(fetch).mockRejectedValue(new Error("down")),
  ];
  for (const cause of problems) {
    startProviders();
    await signInWith("apple", { sub: "x", email: "x@example.com" });
    const [user] = await users();
    cause();
    await deleteUser(env.DB, "admin", String(user?.id));
    expect(await users()).toHaveLength(0);
  }
  expect(logged).toHaveBeenCalledTimes(problems.length);
});

test("the last admin stays, and Apple hears nothing", async () => {
  await signInWith("apple", { sub: "x", email: "boss@example.com" });
  await env.DB.exec("UPDATE user SET role = 'admin'");
  const [user] = await users();
  await expect(deleteUser(env.DB, "x", String(user?.id))).rejects.toThrow(
    "last_admin",
  );
  expect(revoked()).toEqual([]);
});
