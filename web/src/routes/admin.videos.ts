import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { answerUpload } from "../features/admin/video";

export const Route = createFileRoute("/admin/videos")({
  server: {
    handlers: {
      // PUT, because a browser never sends that from another site without asking us first.
      PUT: ({ request }) => answerUpload(env, request),
    },
  },
});
