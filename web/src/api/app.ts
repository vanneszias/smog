import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { locales } from "../db/schema";
import { getGesture } from "../features/gestures/gestures";

const Health = z.object({ ok: z.literal(true) }).openapi("Health");

const Gesture = z
  .object({
    slug: z.string(),
    name: z.string(),
    description: z.string().optional(),
    keywords: z.array(z.string()),
    playbackId: z.string(),
  })
  .openapi("Gesture");

const ApiError = z
  .object({ code: z.string(), message: z.string() })
  .openapi("Error");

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
    path: "/gestures/{slug}",
    operationId: "getGesture",
    request: {
      params: z.object({ slug: z.string() }),
      query: z.object({ locale: z.enum(locales).default("nl") }),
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
    const gesture = await getGesture(c.env.DB, slug, locale);
    if (!gesture) {
      return c.json({ code: "not_found", message: "Gesture not found." }, 404);
    }
    return c.json(gesture, 200);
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
