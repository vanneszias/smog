import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { etag } from "hono/etag";
import { locales } from "../db/schema";
import {
  getGesture,
  listGestures,
  searchGestures,
} from "../features/gestures/gestures";

const Health = z.object({ ok: z.literal(true) }).openapi("Health");

const Gesture = z
  .object({
    slug: z.string(),
    name: z.string(),
    description: z.string().optional(),
    keywords: z.array(z.string()),
    categories: z.array(z.string()).openapi({ description: "Category slugs" }),
    playbackId: z.string(),
  })
  .openapi("Gesture");

const Category = z
  .object({ slug: z.string(), name: z.string() })
  .openapi("Category");

const GestureList = z
  .object({ gestures: z.array(Gesture), categories: z.array(Category) })
  .openapi("GestureList");

const SearchResults = z
  .object({ gestures: z.array(Gesture) })
  .openapi("SearchResults");

const ApiError = z
  .object({ code: z.string(), message: z.string() })
  .openapi("Error");

const locale = z.enum(locales).default("nl");

function json<T extends z.ZodType>(description: string, schema: T) {
  return { description, content: { "application/json": { schema } } };
}

const app = new OpenAPIHono<{ Bindings: Env }>({
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json(
        { code: "invalid_request", message: "The request is not valid." },
        400,
      );
    }
  },
}).basePath("/api");

app.openapi(
  createRoute({
    method: "get",
    path: "/health",
    operationId: "getHealth",
    responses: { 200: json("The server works", Health) },
  }),
  (c) => c.json({ ok: true as const }, 200),
);

app.openapi(
  createRoute({
    method: "get",
    path: "/gestures",
    operationId: "listGestures",
    // Weak, because Cloudflare drops a strong ETag when it compresses.
    middleware: etag({ weak: true }),
    request: { query: z.object({ locale }) },
    responses: {
      200: json("Every gesture, from A to Z", GestureList),
      304: { description: "Nothing changed since the ETag you sent" },
      400: json("The request is not valid", ApiError),
    },
  }),
  async (c) => {
    const list = await listGestures(c.env.DB, c.req.valid("query").locale);
    c.header("Cache-Control", "public, max-age=300");
    return c.json(list, 200);
  },
);

app.openapi(
  createRoute({
    method: "get",
    path: "/search",
    operationId: "searchGestures",
    request: { query: z.object({ q: z.string().default(""), locale }) },
    responses: {
      200: json("At most 50 gestures, best first", SearchResults),
      400: json("The request is not valid", ApiError),
    },
  }),
  async (c) => {
    const { q, locale } = c.req.valid("query");
    return c.json({ gestures: await searchGestures(c.env.DB, q, locale) }, 200);
  },
);

app.openapi(
  createRoute({
    method: "get",
    path: "/gestures/{slug}",
    operationId: "getGesture",
    request: {
      params: z.object({
        slug: z.string().openapi({ description: "The slug, or an old id" }),
      }),
      query: z.object({ locale }),
    },
    responses: {
      200: json("One gesture", Gesture),
      400: json("The request is not valid", ApiError),
      404: json("No such gesture", ApiError),
    },
  }),
  async (c) => {
    const { slug } = c.req.valid("param");
    const { locale } = c.req.valid("query");
    const found = await getGesture(c.env.DB, slug, locale);
    if (!found) {
      return c.json({ code: "not_found", message: "Gesture not found." }, 404);
    }
    return c.json(found.gesture, 200);
  },
);

app.notFound((c) =>
  c.json({ code: "not_found", message: "Page not found." }, 404),
);

app.onError((error, c) => {
  console.error("[api] Failed to answer:", error);
  return c.json(
    { code: "server_error", message: "Something went wrong." },
    500,
  );
});

export const openApiDocument = () =>
  app.getOpenAPIDocument({
    openapi: "3.0.3",
    info: { title: "SMOG API", version: "1" },
  });

export default app;
