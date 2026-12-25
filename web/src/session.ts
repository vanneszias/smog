import { getRequestHeader, setCookie } from "@tanstack/react-start/server";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { findUser, type User } from "./features/account/account";
import { Refused } from "./features/refused";

// Only for pages. The apps send a token, see api/shared.ts.

/** Better Auth decides about the cookie. We pass it on to the browser. */
export function sendCookies(headers: Headers) {
  const cookies = parseSetCookieHeader(headers.get("Set-Cookie") ?? "");
  for (const [name, cookie] of cookies) {
    setCookie(name, cookie.value, toCookieOptions(cookie));
  }
}

export const cookieHeaders = () =>
  new Headers({ cookie: getRequestHeader("cookie") ?? "" });

/** Who is looking at this page? */
export async function getUser(): Promise<User | undefined> {
  if (!getRequestHeader("cookie")?.includes("session_token")) return;
  const { user, headers } = await findUser(cookieHeaders());
  sendCookies(headers);
  return user;
}

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) throw new Refused("signed_out");
  return user;
}

/** An admin can do everything a teacher can. */
export async function requireTeacher(): Promise<User> {
  const user = await requireUser();
  if (user.role === "user") throw new Refused("not_allowed");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") throw new Refused("not_allowed");
  return user;
}
