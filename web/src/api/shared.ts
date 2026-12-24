import { OpenAPIHono, z } from "@hono/zod-openapi";
import { createMiddleware } from "hono/factory";
import { findUser, type User } from "../features/account/account";
import { Refused } from "../features/refused";

export const ApiError = z
  .object({ code: z.string(), message: z.string() })
  .openapi("Error");

export function json<T extends z.ZodType>(description: string, schema: T) {
  return { description, content: { "application/json": { schema } } };
}

export const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { "application/json": { schema } } },
});

export const invalidRequest = {
  code: "invalid_request",
  message: "The request is not valid.",
};

export const createApi = () =>
  new OpenAPIHono<{ Bindings: Env }>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json(invalidRequest, 400);
    },
  });

/** Lets a call in with a token. It never looks at a cookie, so no other site can use it. */
export const signedIn = {
  security: [{ bearer: [] }],
  middleware: createMiddleware<{ Bindings: Env; Variables: { user: User } }>(
    async (c, next) => {
      const authorization = c.req.header("Authorization");
      const { user } = authorization
        ? await findUser(new Headers({ authorization }))
        : {};
      if (!user) throw new Refused("signed_out");
      c.set("user", user);
      await next();
    },
  ),
};

export const signedOut = json("Not signed in", ApiError);
