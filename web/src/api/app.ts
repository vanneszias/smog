import { createRoute, z } from "@hono/zod-openapi";
import { etag } from "hono/etag";
import { HTTPException } from "hono/http-exception";
import {
  type Gesture as FoundGesture,
  getGesture,
  listGestures,
  searchGestures,
} from "../features/gestures/gestures";
import { Refused, type RefusedCode } from "../features/refused";
import { answerWebhook } from "../features/sponsoring/webhook";
import { locales } from "../locales";
import { logError } from "../log";
import { siteUrl } from "../site-url";
import accountApi from "./account";
import guestApi from "./guest";
import lessonsApi from "./lessons";
import listsApi from "./lists";
import { ApiError, createApi, invalidRequest, json } from "./shared";

const Health = z.object({ ok: z.literal(true) }).openapi("Health");

const Gesture = z
  .object({
    slug: z.string(),
    name: z.string(),
    description: z.string().optional(),
    keywords: z.array(z.string()),
    categories: z.array(z.string()).openapi({ description: "Category slugs" }),
    videoUrl: z.string().openapi({
      description:
        "An MP4 (H.264 and AAC). Another video gets another address.",
    }),
    sponsor: z
      .object({
        name: z.string(),
        logoUrl: z.string().optional().openapi({
          description: "A PNG, JPEG or WebP",
        }),
      })
      .optional()
      .openapi({
        description: "Show it at the end of the video, and as text",
      }),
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

/** An app needs whole addresses. */
const forApp = ({ sponsor, ...gesture }: FoundGesture, here: string) => ({
  ...gesture,
  videoUrl: siteUrl(gesture.videoUrl, here),
  ...(sponsor && {
    sponsor: {
      ...sponsor,
      ...(sponsor.logoUrl && { logoUrl: siteUrl(sponsor.logoUrl, here) }),
    },
  }),
});

const locale = z.enum(locales).default("nl");

const app = createApi().basePath("/api");

app.openAPIRegistry.registerComponent("securitySchemes", "bearer", {
  type: "http",
  scheme: "bearer",
});

// Nobody may keep an answer, unless the call says so.
app.use(async (c, next) => {
  await next();
  if (!c.res.headers.has("Cache-Control")) {
    c.header("Cache-Control", "no-store");
  }
});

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
    const { gestures, categories } = await listGestures(
      c.env.DB,
      c.req.valid("query").locale,
    );
    c.header("Cache-Control", "public, max-age=300");
    return c.json(
      { gestures: gestures.map((g) => forApp(g, c.req.url)), categories },
      200,
    );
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
    const found = await searchGestures(c.env.DB, q, locale);
    return c.json({ gestures: found.map((g) => forApp(g, c.req.url)) }, 200);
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
    return c.json(forApp(found.gesture, c.req.url), 200);
  },
);

app.route("/", accountApi);
app.route("/", listsApi);
app.route("/", guestApi);
app.route("/", lessonsApi);

// Only for Mollie, so not in openapi.json.
app.post("/webhooks/mollie", (c) => answerWebhook(c.req.raw));

app.notFound((c) =>
  c.json({ code: "not_found", message: "Page not found." }, 404),
);

const refusals: Record<
  RefusedCode,
  [400 | 401 | 403 | 404 | 409 | 429 | 503, string]
> = {
  signed_out: [401, "Sign in first."],
  wrong_code: [400, "The code is wrong, too old or already used."],
  too_many: [429, "Too many tries. Wait 10 minutes."],
  not_found: [404, "Not found."],
  too_many_lists: [409, "You have the most lists you can have."],
  list_full: [409, "The list is full."],
  list_changed: [409, "The list has changed. Load it again."],
  last_admin: [409, "The last admin cannot be deleted."],
  not_allowed: [403, "Only a teacher or an admin can do this."],
  changed: [409, "Someone else changed this in the meantime."],
  no_video: [409, "This gesture has no video."],
  no_name: [400, "A translation needs a name."],
  bad_video: [400, "Pick an MP4 or MOV up to 100 MB and 60 seconds."],
  video_failed: [400, "The video cannot be converted."],
  bad_drawing: [400, "Pick a PNG or JPEG up to 512 KB and 1200 pixels."],
  pdf_too_big: [409, "A PDF can hold 150 gestures and 15 MB of drawings."],
  was_sponsored: [409, "A gesture that had a sponsor cannot be deleted."],
  not_published: [409, "This gesture is not published."],
  no_payments: [409, "Sponsoring is not possible right now."],
  bad_form: [400, "The form is not valid."],
  bad_vat: [400, "The VAT number is not valid."],
  bad_logo: [
    400,
    "Pick a PNG, JPEG or WebP up to 2 MB and 2000 pixels wide or high.",
  ],
  no_links: [400, "Leave out links."],
  look_in_mollie: [409, "There is nothing to refund here. Look in Mollie."],
  ask_mollie_later: [409, "Mollie does not work right now."],
  too_many_withdrawals: [429, "Too many withdrawals today. Send an email."],
  too_many_checkouts: [429, "Too many payments today. Try again tomorrow."],
  gesture_taken: [409, "A gesture has a sponsor already."],
  not_ready: [503, "Not ready yet. Try again later."],
  payment_failed: [409, "Mollie does not work right now."],
  renewal_waits: [409, "A payment for this renewal is still open."],
};

app.onError((error, c) => {
  if (error instanceof Refused) {
    const [status, message] = refusals[error.code];
    return c.json({ code: error.code, message }, status);
  }
  if (error instanceof HTTPException && error.status < 500) {
    return c.json(invalidRequest, 400); // broken JSON, or not JSON
  }
  logError("[api] Failed to answer:", error);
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
