import { createRoute, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import {
  addFavorites,
  addToList,
  createList,
  deleteList,
  getLists,
  getSharedList,
  isMine,
  type List as MyList,
  removeFavorite,
  removeFromList,
  shareList,
  shareUrl,
  stopSharing,
  updateList,
} from "../features/lists/lists";
import { ListChanges, NewList, Slugs } from "../features/lists/rules";
import { ApiError, body, createApi, json, signedIn, signedOut } from "./shared";

const List = z
  .object({
    id: z.string(),
    name: z.string(),
    notes: z.string().optional(),
    gestures: z.array(z.string()).openapi({ description: "Slugs, in order" }),
    shareUrl: z.string().optional(),
    updatedAt: z.string().openapi({ format: "date-time" }),
  })
  .openapi("List");

const Lists = z
  .object({
    favorites: z
      .array(z.string())
      .openapi({ description: "Slugs, newest first" }),
    lists: z.array(List).openapi({ description: "Newest change first" }),
  })
  .openapi("Lists");

const SharedList = z
  .object({
    name: z.string(),
    notes: z.string().optional(),
    gestures: z.array(z.string()).openapi({ description: "Slugs, in order" }),
  })
  .openapi("SharedList");

const toList = (c: Context, list: MyList) => ({
  id: list.id,
  name: list.name,
  ...(list.notes && { notes: list.notes }),
  gestures: list.gestures,
  ...(list.shareToken && {
    shareUrl: shareUrl(list.shareToken, c.req.url),
  }),
  updatedAt: new Date(list.updatedAt).toISOString(),
});

const invalid = json("The request is not valid", ApiError);
const noList = json("No such list", ApiError);
const listId = { params: z.object({ id: z.string() }) };
const slug = { params: z.object({ slug: z.string() }) };
const listAndSlug = {
  params: z.object({ id: z.string(), slug: z.string() }),
};

const api = createApi();

api.openapi(
  createRoute({
    ...signedIn,
    method: "get",
    path: "/lists",
    operationId: "getLists",
    responses: { 200: json("Your favorites and lists", Lists), 401: signedOut },
  }),
  async (c) => {
    const { favorites, lists } = await getLists(c.env.DB, c.var.user.id);
    return c.json(
      { favorites, lists: lists.map((list) => toList(c, list)) },
      200,
    );
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "post",
    path: "/favorites",
    operationId: "addFavorites",
    description: "Send the newest favorite first. Unknown slugs are skipped.",
    request: body(z.object({ gestures: Slugs })),
    responses: {
      204: { description: "They are favorites now" },
      400: invalid,
      401: signedOut,
    },
  }),
  async (c) => {
    const { gestures } = c.req.valid("json");
    await addFavorites(c.env.DB, c.var.user.id, gestures);
    return c.body(null, 204);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "delete",
    path: "/favorites/{slug}",
    operationId: "removeFavorite",
    request: slug,
    responses: {
      204: { description: "It is not a favorite" },
      401: signedOut,
    },
  }),
  async (c) => {
    await removeFavorite(c.env.DB, c.var.user.id, c.req.valid("param").slug);
    return c.body(null, 204);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "post",
    path: "/lists",
    operationId: "createList",
    request: body(NewList),
    responses: {
      201: json("The new list", List),
      400: invalid,
      401: signedOut,
      409: json("too_many_lists: 100 is the most", ApiError),
    },
  }),
  async (c) => {
    const list = await createList(c.env.DB, c.var.user.id, c.req.valid("json"));
    return c.json(toList(c, list), 201);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "patch",
    path: "/lists/{id}",
    operationId: "updateList",
    description:
      "`gestures` is the full new order, with the same gestures as before.",
    request: { ...listId, ...body(ListChanges) },
    responses: {
      200: json("The changed list", List),
      400: invalid,
      401: signedOut,
      404: noList,
      409: json("list_changed: it holds other gestures now", ApiError),
    },
  }),
  async (c) => {
    const list = await updateList(
      c.env.DB,
      isMine(c.var.user.id),
      c.req.valid("param").id,
      c.req.valid("json"),
    );
    return c.json(toList(c, list), 200);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "delete",
    path: "/lists/{id}",
    operationId: "deleteList",
    request: listId,
    responses: {
      204: { description: "The list is gone" },
      401: signedOut,
      404: noList,
    },
  }),
  async (c) => {
    await deleteList(c.env.DB, isMine(c.var.user.id), c.req.valid("param").id);
    return c.body(null, 204);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "put",
    path: "/lists/{id}/gestures/{slug}",
    operationId: "addToList",
    request: listAndSlug,
    responses: {
      200: json("The list, with the gesture", List),
      401: signedOut,
      404: json("No such list or gesture", ApiError),
      409: json("list_full: 500 is the most", ApiError),
    },
  }),
  async (c) => {
    const { id, slug } = c.req.valid("param");
    const list = await addToList(c.env.DB, isMine(c.var.user.id), id, slug);
    return c.json(toList(c, list), 200);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "delete",
    path: "/lists/{id}/gestures/{slug}",
    operationId: "removeFromList",
    request: listAndSlug,
    responses: {
      200: json("The list, without the gesture", List),
      401: signedOut,
      404: noList,
    },
  }),
  async (c) => {
    const { id, slug } = c.req.valid("param");
    const list = await removeFromList(
      c.env.DB,
      isMine(c.var.user.id),
      id,
      slug,
    );
    return c.json(toList(c, list), 200);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "post",
    path: "/lists/{id}/share",
    operationId: "shareList",
    request: listId,
    responses: {
      200: json("The list, with shareUrl. An old link stays.", List),
      401: signedOut,
      404: noList,
    },
  }),
  async (c) => {
    const { id } = c.req.valid("param");
    return c.json(toList(c, await shareList(c.env.DB, c.var.user.id, id)), 200);
  },
);

api.openapi(
  createRoute({
    ...signedIn,
    method: "delete",
    path: "/lists/{id}/share",
    operationId: "stopSharing",
    request: listId,
    responses: {
      200: json("The list. The old link is dead.", List),
      401: signedOut,
      404: noList,
    },
  }),
  async (c) => {
    const { id } = c.req.valid("param");
    return c.json(
      toList(c, await stopSharing(c.env.DB, c.var.user.id, id)),
      200,
    );
  },
);

api.openapi(
  createRoute({
    method: "get",
    path: "/shared-lists/{token}",
    operationId: "getSharedList",
    request: { params: z.object({ token: z.string() }) },
    responses: {
      200: json("The list behind a view link", SharedList),
      404: noList,
    },
  }),
  async (c) => {
    const { token } = c.req.valid("param");
    const { name, notes, gestures } = await getSharedList(c.env.DB, token);
    return c.json({ name, ...(notes && { notes }), gestures }, 200);
  },
);

export default api;
