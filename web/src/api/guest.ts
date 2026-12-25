import { createRoute, z } from "@hono/zod-openapi";
import { copyGuestLists, GuestId, getGuest } from "../features/lists/guest";
import { ApiError, body, createApi, json, signedIn, signedOut } from "./shared";

const Guest = z
  .object({
    favorites: z.array(z.string()).openapi({
      description: "Slugs, newest first. Also of hidden gestures.",
    }),
    lists: z.array(
      z.object({
        name: z.string(),
        notes: z.string().openapi({ description: "Can be empty" }),
        gestures: z.array(z.string()).openapi({
          description: "Slugs, in order. Also of hidden gestures.",
        }),
      }),
    ),
  })
  .openapi("Guest");

// Always in the body, so the id is never in an address or a log.
const request = body(
  z.object({
    guestId: GuestId.openapi({ description: "`@smog_guest_id` of app 2.1.0" }),
  }),
);
const invalid = json("The request is not valid", ApiError);
const tooMany = json("Too many tries", ApiError);

const api = createApi();

api.openapi(
  createRoute({
    method: "post",
    path: "/guest",
    operationId: "getGuest",
    description:
      "What someone without an account saved in the old app. The same answer every time.",
    request,
    responses: {
      200: json("Favorites and lists. Empty for an unknown id.", Guest),
      400: invalid,
      429: tooMany,
      503: json("The guests are not loaded yet. Try again later.", ApiError),
    },
  }),
  async (c) => {
    const { guestId } = c.req.valid("json");
    const ip = c.req.header("CF-Connecting-IP") ?? "";
    return c.json(await getGuest(guestId, ip), 200);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "post",
    path: "/guest/lists",
    operationId: "copyGuestLists",
    description:
      "Copies the lists of a guest to the first account that asks, once. Send the favorites to `/favorites`.",
    request,
    responses: {
      204: {
        description:
          "The lists are in an account: yours, or that of whoever asked first",
      },
      400: invalid,
      401: signedOut,
      404: json("Unknown id. Keep the lists on the phone.", ApiError),
      429: tooMany,
    },
  }),
  async (c) => {
    const { guestId } = c.req.valid("json");
    const ip = c.req.header("CF-Connecting-IP") ?? "";
    await copyGuestLists(c.var.user.id, guestId, ip);
    return c.body(null, 204);
  },
);

export default api;
