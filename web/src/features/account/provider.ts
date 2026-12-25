import { env } from "cloudflare:workers";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import {
  createAuthorizationURL,
  parseStringBoolean,
  validateAuthorizationCode,
  verifyProviderIdToken,
} from "better-auth/oauth2";
import { apple, google } from "better-auth/social-providers";
import { scramble } from "../limits";
import { Email, maxName, type Provider, providers } from "./rules";

// Everything we say to Google and Apple. What we do with the answer is in provider-sign-in.ts.

const appleTeam = "96XKP6MU2A";

// Optional, so Wrangler does not make types for the two secrets.
const keys = () =>
  env as unknown as Partial<
    Record<
      | "GOOGLE_CLIENT_ID"
      | "GOOGLE_CLIENT_SECRET"
      | "APPLE_SERVICES_ID"
      | "APPLE_KEY_ID"
      | "APPLE_PRIVATE_KEY",
      string
    >
  >;

/** Only the ones that have all their keys. */
export function readyProviders(): Provider[] {
  const k = keys();
  const isReady = {
    google: k.GOOGLE_CLIENT_ID && k.GOOGLE_CLIENT_SECRET,
    apple: k.APPLE_SERVICES_ID && k.APPLE_KEY_ID && k.APPLE_PRIVATE_KEY,
  };
  return providers.filter((provider) => isReady[provider]);
}

const toBase64Url = (data: string | ArrayBuffer) =>
  Buffer.from(data as string).toString("base64url");

/** Apple wants a signed token as the secret. We make a new one each time, so it never runs out. */
async function appleSecret() {
  const { APPLE_SERVICES_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY = "" } = keys();
  const now = Math.floor(Date.now() / 1000);
  const text = [
    { alg: "ES256", kid: APPLE_KEY_ID },
    {
      iss: appleTeam,
      iat: now,
      exp: now + 5 * 60,
      aud: "https://appleid.apple.com",
      sub: APPLE_SERVICES_ID,
    },
  ]
    .map((part) => toBase64Url(JSON.stringify(part)))
    .join(".");
  const algorithm = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Buffer.from(APPLE_PRIVATE_KEY.replace(/-----[^-]+-----|\s/g, ""), "base64"),
    algorithm,
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    algorithm,
    key,
    new TextEncoder().encode(text),
  );
  return `${text}.${toBase64Url(signature)}`;
}

const getOptions = async (provider: Provider) =>
  provider === "google"
    ? {
        clientId: keys().GOOGLE_CLIENT_ID ?? "",
        clientSecret: keys().GOOGLE_CLIENT_SECRET ?? "",
      }
    : {
        clientId: keys().APPLE_SERVICES_ID ?? "",
        clientSecret: await appleSecret(),
      };

// Both follow from the state and our secret, so we do not have to keep them.
const nonceOf = (state: string) => scramble(`nonce ${state}`);
const verifierOf = (state: string) => scramble(`verifier ${state}`);

/** Must be exactly one of the addresses in the consoles of Google and Apple. */
const callbackOf = (provider: Provider, here: string) =>
  new URL(`/sign-in/${provider}/callback`, here).href;

/** The page of Google or Apple where someone signs in. */
export async function providerPage(
  provider: Provider,
  state: string,
  here: string,
) {
  const shared = {
    id: provider,
    options: await getOptions(provider),
    state,
    nonce: nonceOf(state),
    redirectURI: callbackOf(provider, here),
  };
  const url = await createAuthorizationURL(
    provider === "google"
      ? {
          ...shared,
          authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
          scopes: ["openid", "email", "profile"],
          codeVerifier: verifierOf(state),
          prompt: "select_account", // computers at school are shared
        }
      : {
          ...shared,
          authorizationEndpoint: "https://appleid.apple.com/auth/authorize",
          scopes: ["name", "email"],
          responseMode: "form_post", // Apple wants this when we ask for a name. It has no PKCE.
        },
  );
  return url.href;
}

export type Person = {
  /** Their id at Google or Apple. Never changes. */
  id: string;
  /** Only when Google or Apple checked it. */
  email?: string;
  /** False when the address could belong to someone else by now. */
  isEmailCurrent: boolean;
  name: string;
  /** Encrypted. Only Apple gives one, and we only use it to delete an account. */
  refreshToken?: string;
};

/** Apple sends the name once, next to the code. */
function readAppleName(user: string | null) {
  try {
    const { firstName, lastName } = JSON.parse(user ?? "").name;
    return [firstName, lastName].filter((x) => typeof x === "string").join(" ");
  } catch {
    return "";
  }
}

const cleanName = (name: unknown) =>
  typeof name === "string"
    ? name
        .replace(/[\p{C}\s]+/gu, " ")
        .trim()
        .slice(0, maxName)
        .trim()
    : "";

/** Swaps the code for who it is. Throws when anything is wrong. Its errors hold no code or token. */
export async function readPerson(
  provider: Provider,
  answer: URLSearchParams,
  state: string,
  here: string,
): Promise<Person> {
  const options = await getOptions(provider);
  const { idToken = "", refreshToken } = await validateAuthorizationCode({
    code: answer.get("code") ?? "",
    codeVerifier: provider === "google" ? verifierOf(state) : undefined,
    redirectURI: callbackOf(provider, here),
    options,
    tokenEndpoint:
      provider === "google"
        ? "https://oauth2.googleapis.com/token"
        : "https://appleid.apple.com/auth/token",
  }).catch((error) => {
    throw new Error(`no token: ${error?.status} ${error?.error ?? ""}`);
  });

  // Checks the signature, issuer, audience, time and nonce.
  const rules = provider === "google" ? google(options) : apple(options);
  if (!(await verifyProviderIdToken(rules, idToken, nonceOf(state)))) {
    throw new Error("the id token is not valid");
  }
  const claims = JSON.parse(
    Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString(),
  );
  const email = Email.safeParse(claims.email);
  return {
    id: claims.sub,
    email:
      email.success && parseStringBoolean(claims.email_verified)
        ? email.data
        : undefined,
    // Google only checks other addresses once: developers.google.com/identity/gsi/web/guides/verify-google-id-token
    isEmailCurrent:
      provider === "apple" ||
      Boolean(claims.hd) ||
      Boolean(email.data?.endsWith("@gmail.com")),
    name: cleanName(
      provider === "google" ? claims.name : readAppleName(answer.get("user")),
    ),
    refreshToken:
      provider === "apple" && refreshToken
        ? await symmetricEncrypt({ key: env.AUTH_SECRET, data: refreshToken })
        : undefined,
  };
}

/** Apple wants this when someone deletes their account. */
export async function revokeApple(refreshToken: string) {
  const { clientId, clientSecret } = await getOptions("apple");
  const response = await fetch("https://appleid.apple.com/auth/revoke", {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      token: await symmetricDecrypt({
        key: env.AUTH_SECRET,
        data: refreshToken,
      }),
      token_type_hint: "refresh_token",
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Apple answered ${response.status}`);
}
