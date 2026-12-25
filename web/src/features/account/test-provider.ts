import { env } from "cloudflare:workers";
import { createHash } from "node:crypto";
import { vi } from "vitest";
import type { Locale } from "../../locales";
import { endTrip, startTrip } from "./provider-sign-in";
import type { Provider } from "./rules";

// A small Google and Apple, with their own keys. Nothing goes over the network.

export const here = "https://smog.example";

const rsa = {
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};
const makeRsa = () =>
  crypto.subtle.generateKey(rsa, true, [
    "sign",
    "verify",
  ]) as Promise<CryptoKeyPair>;
const ecdsa = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };

const signing = await makeRsa();
export const otherKey = (await makeRsa()).privateKey;
const applePair = (await crypto.subtle.generateKey(ecdsa, true, [
  "sign",
  "verify",
])) as CryptoKeyPair;
const p8 = Buffer.from(
  (await crypto.subtle.exportKey("pkcs8", applePair.privateKey)) as ArrayBuffer,
).toString("base64");

const encode = (part: object) =>
  Buffer.from(JSON.stringify(part)).toString("base64url");
const decode = (part = "") =>
  JSON.parse(Buffer.from(part, "base64url").toString());

const makeIdToken = async (claims: object, key: CryptoKey) => {
  const text = `${encode({ alg: "RS256", kid: "k1" })}.${encode(claims)}`;
  const signature = await crypto.subtle.sign(
    rsa,
    key,
    new TextEncoder().encode(text),
  );
  return `${text}.${Buffer.from(signature).toString("base64url")}`;
};

export const fake = {
  /** What the token calls and the revoke calls got. */
  calls: [] as { url: string; form: Record<string, string> }[],
  revokeStatus: 200,
  codes: new Map<
    string,
    { claims: Record<string, unknown>; key: CryptoKey; challenge?: string }
  >(),
};

/** Throws when the client secret of Apple is not right. */
async function checkAppleSecret(secret = "") {
  const [header, payload, signature = ""] = secret.split(".");
  const isSigned = await crypto.subtle.verify(
    ecdsa,
    applePair.publicKey,
    Buffer.from(signature, "base64url"),
    new TextEncoder().encode(`${header}.${payload}`),
  );
  const { iss, sub, aud, exp } = decode(payload);
  if (
    !isSigned ||
    decode(header).kid !== "KEY1234567" ||
    `${iss} ${sub} ${aud}` !==
      "96XKP6MU2A be.zias.smog.web https://appleid.apple.com" ||
    exp * 1000 < Date.now()
  ) {
    throw new Error("Wrong client secret");
  }
}

async function answer(input: unknown, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  if (/\/(certs|auth\/keys)$/.test(url)) {
    const jwk = await crypto.subtle.exportKey("jwk", signing.publicKey);
    return Response.json({ keys: [{ ...jwk, kid: "k1", alg: "RS256" }] });
  }
  const form = Object.fromEntries(new URLSearchParams(String(init?.body)));
  fake.calls.push({ url, form });
  if (url.startsWith("https://appleid.apple.com/")) {
    await checkAppleSecret(form.client_secret);
  }
  if (url === "https://appleid.apple.com/auth/revoke") {
    return new Response(null, { status: fake.revokeStatus });
  }
  if (!/^https:\/\/(oauth2\.googleapis|appleid\.apple)\.com\//.test(url)) {
    throw new Error(`Not ${url}`);
  }
  const found = fake.codes.get(form.code ?? "");
  fake.codes.delete(form.code ?? "");
  const verifier = createHash("sha256").update(form.code_verifier ?? "");
  if (
    !found ||
    (found.challenge && found.challenge !== verifier.digest("base64url"))
  ) {
    return Response.json({ error: "invalid_grant" }, { status: 400 });
  }
  return Response.json({
    access_token: "access-secret",
    refresh_token: "refresh-secret",
    id_token: await makeIdToken(found.claims, found.key),
    token_type: "Bearer",
    expires_in: 3600,
  });
}

export function startProviders() {
  Object.assign(env, {
    GOOGLE_CLIENT_ID: "google-client",
    GOOGLE_CLIENT_SECRET: "google-secret",
    APPLE_SERVICES_ID: "be.zias.smog.web",
    APPLE_KEY_ID: "KEY1234567",
    APPLE_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\n${p8.replace(/(.{64})/g, "$1\n")}\n-----END PRIVATE KEY-----\n`,
  });
  fake.calls.length = 0;
  fake.revokeStatus = 200;
  fake.codes.clear();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
    answer(input, init),
  );
}

/** Goes to Google or Apple. Gives where we went, and the cookie the browser got. */
export async function start(
  provider: Provider,
  {
    locale = "nl",
    ip = crypto.randomUUID(),
    ...way
  }: { locale?: Locale; back?: string; challenge?: string; ip?: string } = {},
) {
  const request = new Request(`${here}/sign-in/${provider}`, {
    headers: { "CF-Connecting-IP": ip },
  });
  const { challenge, back = "/favorites" } = way;
  const response = await startTrip(request, {
    provider,
    locale,
    ...(challenge === undefined ? { back } : { challenge }),
  });
  const location = new URL(response.headers.get("Location") ?? "");
  const setCookie = response.headers.get("Set-Cookie") ?? "";
  return {
    location,
    setCookie,
    provider,
    cookie: setCookie.split(";")[0] ?? "",
    state: location.searchParams.get("state") ?? "",
  };
}

type Trip = Awaited<ReturnType<typeof start>>;

/** Someone says yes there. Gives what the browser then sends to us. */
export function agree(
  { provider, location, state }: Trip,
  claims: Record<string, unknown>,
  { key = signing.privateKey, user }: { key?: CryptoKey; user?: object } = {},
) {
  const now = Math.floor(Date.now() / 1000);
  const code = `code-${crypto.randomUUID()}`;
  fake.codes.set(code, {
    key,
    challenge: location.searchParams.get("code_challenge") ?? undefined,
    claims: {
      iss:
        provider === "google"
          ? "https://accounts.google.com"
          : "https://appleid.apple.com",
      aud: location.searchParams.get("client_id"),
      iat: now,
      exp: now + 3600,
      nonce: location.searchParams.get("nonce"),
      email_verified: provider === "google" ? true : "true",
      ...claims,
    },
  });
  return { state, code, ...(user && { user: JSON.stringify(user) }) };
}

/** The browser comes back to us. */
export async function comeBack(
  provider: Provider,
  cookie: string,
  answer: Record<string, string>,
) {
  const url = `${here}/sign-in/${provider}/callback`;
  const form = new URLSearchParams(answer);
  const response = await endTrip(
    provider === "google"
      ? new Request(`${url}?${form}`, { headers: { Cookie: cookie } })
      : new Request(url, {
          method: "POST",
          body: form,
          headers: { Cookie: cookie, Origin: "https://appleid.apple.com" },
        }),
    provider,
  );
  return {
    status: response.status,
    location: response.headers.get("Location") ?? "",
    session: response.headers
      .getSetCookie()
      .find((c) => c.includes("session_token="))
      ?.split(";")[0],
  };
}

/** The whole way, on the site. */
export async function signInWith(
  provider: Provider,
  claims: Record<string, unknown>,
  more?: { key?: CryptoKey; user?: object; locale?: Locale; back?: string },
) {
  const trip = await start(provider, more);
  return comeBack(provider, trip.cookie, agree(trip, claims, more));
}
