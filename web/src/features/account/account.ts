import { env } from "cloudflare:workers";
import { createHmac } from "node:crypto";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { bearer, emailOTP } from "better-auth/plugins";
import { and, asc, eq, exists, ne, notExists, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { z } from "zod";
import * as schema from "../../db/schema";
import { list, roles, user, verification } from "../../db/schema";
import { sendEmail } from "../../email";
import { type Locale, locales } from "../../locales";
import { logError } from "../../log";
import { texts } from "../../texts";
import { Refused } from "../refused";
import type { AccountChanges } from "./rules";

export type User = Pick<
  typeof user.$inferSelect,
  "id" | "email" | "name" | "locale" | "role"
>;

const day = 24 * 60 * 60;

/** A plain hash of 6 digits is easy to guess. This one needs our secret. */
const scramble = (text: string) =>
  createHmac("sha256", env.AUTH_SECRET).update(text).digest("hex");

// We call Better Auth ourselves. Its own addresses are not on the internet.
const createAuth = () =>
  betterAuth({
    secret: env.AUTH_SECRET,
    baseURL: "https://smog.invalid", // not used, but without it Better Auth warns
    database: drizzleAdapter(drizzle(env.DB), { provider: "sqlite", schema }),
    session: { expiresIn: 90 * day, updateAge: day },
    user: {
      additionalFields: {
        role: { type: [...roles], input: false, defaultValue: "user" },
        locale: { type: [...locales], defaultValue: "nl" },
      },
    },
    advanced: { useSecureCookies: true },
    logger: { log: (_level, message, error) => logError(message, error) },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 5 * 60,
        allowedAttempts: 3,
        storeOTP: { hash: async (code) => scramble(code) },
        sendVerificationOTP: async () => {}, // sendCode does it, in the right language
      }),
      bearer({ requireSignature: true }),
    ],
  });

const tenMinutes = 10 * 60_000;
const limits = {
  ask: { email: 5, network: 60 }, // a whole school can share one network
  try: { email: 10, network: 60 },
};

/**
 * Counts per email address and per network, in the table of the codes. Better Auth
 * clears old rows there. The name of a row is scrambled, so we keep no IP address.
 */
async function checkLimits(
  action: keyof typeof limits,
  email: string,
  ip: string,
) {
  // With IPv6 one home has many addresses. The first four parts are the same.
  const network = ip.split("::")[0]?.split(":").slice(0, 4).join(":");
  const now = Date.now();
  const db = drizzle(env.DB);
  const count = (who: string) => {
    const id = scramble(`${action}:${who}`);
    const { expiresAt, value } = verification;
    return db
      .insert(verification)
      .values({
        id,
        identifier: id,
        value: "1",
        expiresAt: new Date(now + tenMinutes),
        createdAt: new Date(now),
        updatedAt: new Date(now),
      })
      .onConflictDoUpdate({
        target: verification.id,
        set: {
          value: sql`CASE WHEN ${expiresAt} < ${now} THEN 1 ELSE ${value} + 1 END`,
          expiresAt: sql`CASE WHEN ${expiresAt} < ${now} THEN ${now + tenMinutes} ELSE ${expiresAt} END`,
        },
      })
      .returning({ value });
  };
  const [[byEmail], [byNetwork]] = await db.batch([
    count(email),
    count(`network ${network}`),
  ]);
  const max = limits[action];
  if (
    Number(byEmail?.value) > max.email ||
    Number(byNetwork?.value) > max.network
  ) {
    throw new Refused("too_many");
  }
}

/** Emails a code. Does the same for someone new and for someone we know. */
export async function sendCode(email: string, locale: Locale, ip: string) {
  await checkLimits("ask", email, ip);
  const code = await createAuth().api.createVerificationOTP({
    body: { email, type: "sign-in" },
  });
  const t = texts[locale];
  await sendEmail({
    to: email,
    subject: t.codeSubject(code),
    text: `${t.codeIntro}\n\n${code}\n\n${t.codeHelp}`,
    html: `<!DOCTYPE html><html lang="${locale}"><body><p>${t.codeIntro}</p><p><strong>${code}</strong></p><p>${t.codeHelp}</p></body></html>`,
  });
}

/** Signs in, and makes the account the first time. */
export async function signIn(
  email: string,
  code: string,
  locale: Locale, // only for a new account
  ip: string,
): Promise<{ user: User; token: string; headers: Headers }> {
  await checkLimits("try", email, ip);
  try {
    const { response, headers } = await createAuth().api.signInEmailOTP({
      body: { email, otp: code, locale },
      returnHeaders: true,
    });
    return {
      user: response.user as unknown as User, // its types miss our two fields
      token: headers.get("set-auth-token") as string,
      headers,
    };
  } catch (error) {
    if (error instanceof APIError && error.statusCode < 500) {
      throw new Refused("wrong_code");
    }
    throw error;
  }
}

/** Who sends this cookie or this token? Using a session makes it last longer. */
export async function findUser(headers: Headers) {
  const { response, headers: answer } = await createAuth().api.getSession({
    headers,
    returnHeaders: true,
  });
  return { user: response?.user as User | undefined, headers: answer };
}

export async function signOut(headers: Headers) {
  const answer = await createAuth().api.signOut({
    headers,
    returnHeaders: true,
  });
  return answer.headers;
}

export async function updateUser(
  id: string,
  changes: z.infer<typeof AccountChanges>,
): Promise<User> {
  const [updated] = await drizzle(env.DB)
    .update(user)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(user.id, id))
    .returning();
  if (!updated) throw new Refused("signed_out");
  return updated;
}

/**
 * Favorites, lists, sessions and codes go too. Lessons go to the first other admin.
 * The last admin stays.
 */
export async function deleteAccount({ id, email, role }: User) {
  const db = drizzle(env.DB);
  const otherAdmin = db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, "admin"), ne(user.id, id)))
    .orderBy(asc(user.createdAt))
    .limit(1);
  // One statement checks and deletes, so two admins cannot both leave.
  const [, deleted] = await db.batch([
    db
      .update(list)
      .set({ ownerId: sql`(${otherAdmin})` })
      .where(
        and(eq(list.ownerId, id), eq(list.forTeachers, 1), exists(otherAdmin)),
      ),
    db
      .delete(user)
      .where(
        and(
          eq(user.id, id),
          sql`(role <> 'admin' OR (SELECT count(*) FROM user WHERE role = 'admin') > 1)`,
        ),
      )
      .returning({ id: user.id }),
    db
      .delete(verification)
      .where(
        and(
          eq(verification.identifier, `sign-in-otp-${email}`),
          notExists(
            db.select({ id: user.id }).from(user).where(eq(user.email, email)),
          ),
        ),
      ),
  ]);
  if (!deleted.length) {
    throw new Refused(role === "admin" ? "last_admin" : "signed_out");
  }
}
