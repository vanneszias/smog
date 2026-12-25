import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { serveVideo } from "../features/gestures/serve-video";

export const Route = createFileRoute("/videos/$name")({
  server: {
    handlers: {
      // Also answers HEAD.
      GET: ({ request, params }) => serveVideo(env.FILES, request, params.name),
    },
  },
});
