import { createRoute, z } from "@hono/zod-openapi";
import { roles } from "../db/schema";
import {
  deleteAccount,
  type User as SignedInUser,
  sendCode,
  signIn,
  signOut,
  updateUser,
} from "../features/account/account";
import { signInApp } from "../features/account/provider-sign-in";
import { AccountChanges, Code, Email } from "../features/account/rules";
import { locales } from "../locales";
import { ApiError, body, createApi, json, signedIn, signedOut } from "./shared";

const User = z
  .object({
    email: z.string(),
    name: z.string().optional(),
    locale: z.enum(locales),
    role: z.enum(roles),
  })
  .openapi("User");

const SignedIn = z
  .object({ token: z.string(), user: User })
  .openapi("SignedIn");

const toUser = ({ email, name, locale, role }: SignedInUser) => ({
  email,
  ...(name && { name }),
  locale,
  role,
});

const locale = z.enum(locales);

const api = createApi();

api.openapi(
  createRoute({
    method: "post",
    path: "/sign-in/code",
    operationId: "sendCode",
    request: body(z.object({ email: Email, locale })),
    responses: {
      204: { description: "We sent a code, if the address exists" },
      400: json("The request is not valid", ApiError),
      429: json("Too many tries", ApiError),
    },
  }),
  async (c) => {
    const { email, locale } = c.req.valid("json");
    await sendCode(email, locale, c.req.header("CF-Connecting-IP") ?? "");
    return c.body(null, 204);
  },
);

api.openapi(
  createRoute({
    method: "post",
    path: "/sign-in",
    operationId: "signIn",
    request: body(
      z.object({
        email: Email,
        code: Code,
        locale: locale.openapi({ description: "Only for a new account" }),
      }),
    ),
    responses: {
      200: json("Signed in. Keep the token safe.", SignedIn),
      400: json("wrong_code: wrong, too old or already used", ApiError),
      429: json("Too many tries", ApiError),
    },
  }),
  async (c) => {
    const { email, code, locale } = c.req.valid("json");
    const ip = c.req.header("CF-Connecting-IP") ?? "";
    const { token, user } = await signIn(email, code, locale, ip);
    return c.json({ token, user: toUser(user) }, 200);
  },
);

api.openapi(
  createRoute({
    method: "post",
    path: "/sign-in/app",
    operationId: "signInApp",
    description:
      "The last step of Google and Apple. Before this, open /sign-in/app/google or /sign-in/app/apple on the site in the browser, with ?challenge= (the SHA-256 of the verifier, in base64url) and &locale=. It ends on smog://sign-in?code= or smog://sign-in?error= (cancelled or failed).",
    request: body(
      z.object({
        code: z.string().max(100),
        verifier: z.string().max(200).openapi({
          description: "The random text the app made at the start",
        }),
      }),
    ),
    responses: {
      200: json("Signed in. Keep the token safe.", SignedIn),
      400: json("wrong_code: wrong, too old or already used", ApiError),
      429: json("Too many tries", ApiError),
    },
  }),
  async (c) => {
    const { code, verifier } = c.req.valid("json");
    const ip = c.req.header("CF-Connecting-IP") ?? "";
    const { token, user } = await signInApp(code, verifier, ip);
    return c.json({ token, user: toUser(user) }, 200);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "post",
    path: "/sign-out",
    operationId: "signOut",
    responses: {
      204: { description: "The token no longer works" },
      401: signedOut,
    },
  }),
  async (c) => {
    const authorization = c.req.header("Authorization") ?? "";
    await signOut(new Headers({ authorization }));
    return c.body(null, 204);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "get",
    path: "/me",
    operationId: "getMe",
    responses: { 200: json("Who you are", User), 401: signedOut },
  }),
  (c) => c.json(toUser(c.var.user), 200),
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "patch",
    path: "/me",
    operationId: "updateMe",
    request: body(AccountChanges),
    responses: {
      200: json("Who you are now", User),
      400: json("The request is not valid", ApiError),
      401: signedOut,
    },
  }),
  async (c) =>
    c.json(toUser(await updateUser(c.var.user.id, c.req.valid("json"))), 200),
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "delete",
    path: "/me",
    operationId: "deleteMe",
    responses: {
      204: { description: "The account is gone" },
      401: signedOut,
      409: json("last_admin: the last admin cannot go", ApiError),
    },
  }),
  async (c) => {
    await deleteAccount(c.var.user);
    return c.body(null, 204);
  },
);

export default api;
