import { env } from "cloudflare:workers";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { safeBack } from "../../back";
import { verification } from "../../db/schema";
import type { Locale } from "../../locales";
import { logError } from "../../log";
import { checkLimits, networkOf, scramble } from "../limits";
import { Refused } from "../refused";
import { startSession } from "./account";
import {
  type Person,
  providerPage,
  readPerson,
  readyProviders,
} from "./provider";
import type { Provider, SignInError } from "./rules";

// Sign in with Google or Apple, in a browser. The site and the apps use the same two steps.
// An app gets a code at the end, and swaps it for a token with a secret only that app knows.

/** What we remember while someone is at Google or Apple. */
type Trip = { provider: Provider; locale: Locale } & (
  | { back: string; challenge?: undefined }
  | { challenge: string; back?: undefined }
);

type AppCode = { userId: string; challenge: string };

const newSecret = () => randomBytes(32).toString("base64url");

/** Keeps something until `take`. The name is a secret, so we only keep its hash. */
async function keep(name: string, value: Trip | AppCode, minutes: number) {
  const id = scramble(name);
  const now = new Date();
  await drizzle(env.DB)
    .insert(verification)
    .values({
      id,
      identifier: id,
      value: JSON.stringify(value),
      expiresAt: new Date(now.getTime() + minutes * 60_000),
      createdAt: now,
      updatedAt: now,
    });
}

/** Works once, also when two ask at the same moment. */
async function take<T extends Trip | AppCode>(name: string) {
  const [row] = await drizzle(env.DB)
    .delete(verification)
    .where(
      and(
        eq(verification.id, scramble(name)),
        gt(verification.expiresAt, new Date()),
      ),
    )
    .returning({ value: verification.value });
  return row && (JSON.parse(row.value) as T);
}

/** So nobody looks at an empty page when Google or Apple does not answer. */
async function inTime<T>(work: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no answer in time")), 10_000);
  });
  try {
    return await Promise.race([work, tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

const cookieName = "__Host-sign-in";

/** Apple comes back with a POST from its own site. A browser only sends SameSite=None then. */
const cookie = (provider: Provider, value: string, seconds: number) =>
  `${cookieName}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=${provider === "apple" ? "None" : "Lax"}`;

function goTo(location: string, cookies: string[] = []) {
  const headers = new Headers({ Location: location });
  for (const value of cookies) headers.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers });
}

const toApp = (answer: { code: string } | { error: "cancelled" | "failed" }) =>
  `smog://sign-in?${new URLSearchParams(answer)}`;

/** Back to where they came from: the app, or our page to sign in. */
function stop(
  error: SignInError,
  { isApp, here, back }: { isApp: boolean; here: string; back?: string },
) {
  if (isApp) {
    return toApp({ error: error === "cancelled" ? "cancelled" : "failed" });
  }
  const url = new URL("/sign-in", here);
  url.searchParams.set("error", error);
  if (back) url.searchParams.set("back", back);
  return url.href;
}

/** Step 1: off to Google or Apple. */
export async function startTrip(request: Request, trip: Trip) {
  const { provider, back, challenge } = trip;
  const isApp = challenge !== undefined;
  const fail = (error: SignInError) =>
    goTo(stop(error, { isApp, here: request.url, back }));
  try {
    if (!readyProviders().includes(provider)) return fail("failed");
    if (isApp && !/^[\w-]{43}$/.test(challenge)) return fail("failed");
    const ip = request.headers.get("CF-Connecting-IP") ?? "";
    await checkLimits({ [`start:${networkOf(ip)}`]: 60 }, 10);

    // The start of the state only says where an error goes when we forgot the rest.
    const state = `${isApp ? "app" : "site"}.${newSecret()}`;
    await keep(`trip ${state}`, trip, 15);
    return goTo(await providerPage(provider, state, request.url), [
      cookie(provider, state, 15 * 60),
    ]);
  } catch (error) {
    if (error instanceof Refused) return fail("too_many");
    logError(`[sign-in] Failed to start with ${provider}:`, error);
    return fail("failed");
  }
}

/** Step 2: Google or Apple sends them back to us. */
export async function endTrip(request: Request, provider: Provider) {
  const answer =
    request.method === "POST"
      ? new URLSearchParams(await request.text())
      : new URL(request.url).searchParams;
  const state = answer.get("state") ?? "";
  const isApp = state.startsWith("app.");
  let back: string | undefined;
  // The same browser must have started this. Else someone could sign you in to their account.
  const isOurs =
    state !== "" &&
    (request.headers.get("Cookie")?.split(/;\s*/) ?? []).includes(
      `${cookieName}=${state}`,
    );
  // Another cookie is from a newer try. That one must still work.
  const end = (location: string, cookies: string[] = []) =>
    goTo(location, isOurs ? [...cookies, cookie(provider, "", 0)] : cookies);
  const fail = (error: SignInError) =>
    end(stop(error, { isApp, here: request.url, back }));

  try {
    if (!isOurs) return fail("failed");
    const trip = await take<Trip>(`trip ${state}`);
    if (trip?.provider !== provider) return fail("failed");
    back = trip.back;

    const error = answer.get("error");
    if (error) {
      const didCancel = ["access_denied", "user_cancelled_authorize"];
      return fail(didCancel.includes(error) ? "cancelled" : "failed");
    }

    const person = await inTime(
      readPerson(provider, answer, state, request.url),
    );
    const userId = await findOrMakeUser(provider, person, trip.locale);
    if (!userId) return fail("no_email");

    if (trip.challenge !== undefined) {
      const code = newSecret();
      await keep(`app ${code}`, { userId, challenge: trip.challenge }, 2);
      return end(toApp({ code }));
    }
    const { headers } = await startSession(userId);
    return end(safeBack(trip.back, request.url), headers.getSetCookie());
  } catch (error) {
    logError(`[sign-in] Failed with ${provider}:`, error);
    return fail("failed");
  }
}

/**
 * Who has this id at Google or Apple? Else who has this email address? Else someone new.
 * In one batch, so two at the same moment find the same account. Nothing when we
 * do not know them and there is no checked email address. Nor when a teacher or
 * admin has that address and it could be someone else's by now: they need a code.
 */
async function findOrMakeUser(
  provider: Provider,
  { id, email, isEmailCurrent, name, refreshToken }: Person,
  locale: Locale,
) {
  const now = Date.now();
  const run = (query: string, ...values: unknown[]) =>
    env.DB.prepare(query).bind(provider, id, ...values);
  const linked =
    "SELECT user_id FROM account WHERE provider_id = ?1 AND account_id = ?2";
  const results = await env.DB.batch<{ user_id: string }>([
    run(
      `INSERT INTO user (id, name, email, email_verified, locale, created_at, updated_at)
      SELECT ?3, '', ?4, 1, ?5, ?6, ?6 WHERE ?4 IS NOT NULL AND NOT EXISTS (${linked})
      ON CONFLICT (email) DO NOTHING`,
      crypto.randomUUID(),
      email ?? null,
      locale,
      now,
    ),
    run(
      `INSERT INTO account (id, user_id, provider_id, account_id, created_at, updated_at)
      SELECT ?3, id, ?1, ?2, ?5, ?5 FROM user
      WHERE email = ?4 AND (?6 OR role = 'user')
      ON CONFLICT (provider_id, account_id) DO NOTHING`,
      crypto.randomUUID(),
      email ?? null,
      now,
      isEmailCurrent ? 1 : 0,
    ),
    run(
      `UPDATE account SET refresh_token = coalesce(?3, refresh_token), updated_at = ?4
      WHERE provider_id = ?1 AND account_id = ?2`,
      refreshToken ?? null,
      now,
    ),
    run(
      `UPDATE user SET name = ?3, updated_at = ?4
      WHERE id = (${linked}) AND name = '' AND ?3 <> ''`,
      name,
      now,
    ),
    run(linked),
  ]);
  return results.at(-1)?.results[0]?.user_id;
}

/** Step 3, only for the apps: the code and their secret, for a token. */
export async function signInApp(code: string, verifier: string, ip: string) {
  await checkLimits({ [`app:${networkOf(ip)}`]: 60 }, 10);
  const found = await take<AppCode>(`app ${code}`);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  if (found?.challenge !== challenge) throw new Refused("wrong_code");
  return startSession(found.userId);
}
