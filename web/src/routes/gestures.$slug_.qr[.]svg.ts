import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { renderSVG } from "uqr";
import { getGesture } from "../features/gestures/gestures";

export const Route = createFileRoute("/gestures/$slug_/qr.svg")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const found = await getGesture(env.DB, params.slug, "nl");
        if (!found) return new Response("Not found", { status: 404 });

        const page = new URL(`/gestures/${found.gesture.slug}`, request.url);
        return new Response(renderSVG(page.href, { border: 4 }), {
          headers: {
            "Content-Type": "image/svg+xml",
            "Cache-Control": "public, max-age=86400",
          },
        });
      },
    },
  },
});
