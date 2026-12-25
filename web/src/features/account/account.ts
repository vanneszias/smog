import { env } from "cloudflare:workers";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { betterAuth } from "better-auth/minimal";
import { bearer, emailOTP } from "better-auth/plugins";
import { and, asc, eq, exists, ne, notExists, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import * as schema from "../../db/schema";
import { account, list, roles, user, verification } from "../../db/schema";
import { sendEmail } from "../../email";
import { type Locale, locales } from "../../locales";
import { logError } from "../../log";
import { texts } from "../../texts";
import { checkLimits, networkOf, scramble } from "../limits";
import { Refused } from "../refused";
import { revokeApple } from "./provider";
import type { AccountChanges } from "./rules";

export type User = Pick<
  typeof user.$inferSelect,
  "id" | "email" | "name" | "locale" | "role"
>;

const day = 24 * 60 * 60;

/** Signs in someone we already checked. Server only, so it has no address. */
const startSessionEndpoint = createAuthEndpoint.serverOnly(
  { method: "POST", body: z.object({ userId: z.string() }) },
  async (ctx) => {
    const { internalAdapter } = ctx.context;
    const user = await internalAdapter.findUserById(ctx.body.userId);
    if (!user) throw new APIError("UNAUTHORIZED"); // deleted a moment ago
    const session = await internalAdapter.createSession(user.id);
    await setSessionCookie(ctx, { session, user });
    return { user };
  },
);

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
      { id: "smog", endpoints: { startSession: startSessionEndpoint } },
    ],
  });

const limitTries = (action: string, max: number, email: string, ip: string) =>
  checkLimits(
    {
      [`${action}:${email}`]: max,
      [`${action}:${networkOf(ip)}`]: 60, // a whole school can share one network
    },
    10,
  );

/** Emails a code. Does the same for someone new and for someone we know. */
export async function sendCode(email: string, locale: Locale, ip: string) {
  await limitTries("ask", 5, email, ip);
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
) {
  await limitTries("try", 10, email, ip);
  return toSignedIn(
    createAuth().api.signInEmailOTP({
      body: { email, otp: code, locale },
      returnHeaders: true,
    }),
  );
}

/** After Google or Apple told us who it is. */
export const startSession = (userId: string) =>
  toSignedIn(
    createAuth().api.startSession({ body: { userId }, returnHeaders: true }),
  );

async function toSignedIn(
  answer: Promise<{ response: { user: object }; headers: Headers }>,
): Promise<{ user: User; token: string; headers: Headers }> {
  try {
    const { response, headers } = await answer;
    return {
      user: response.user as User, // its types miss our two fields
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
 * The last admin stays. Apple hears it too, but never stops us.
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
  const [apple, , deleted] = await db.batch([
    db
      .select({ refreshToken: account.refreshToken })
      .from(account)
      .where(and(eq(account.userId, id), eq(account.providerId, "apple"))),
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
  for (const { refreshToken } of apple) {
    if (!refreshToken) continue;
    await revokeApple(refreshToken).catch((error) =>
      logError(
        "[account] Failed to tell Apple about a deleted account:",
        error,
      ),
    );
  }
}
