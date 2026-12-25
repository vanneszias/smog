import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { getLogo } from "../features/sponsoring/logo";
import { answerFile } from "../features/teaching/guard";
import { getUser } from "../session";

export const Route = createFileRoute("/logos/$id")({
  server: {
    handlers: {
      GET: ({ params }) =>
        answerFile(async () => {
          const isAdmin = (await getUser())?.role === "admin";
          const file = await getLogo(env, params.id, isAdmin);
          return {
            body: file.body,
            headers: { "Content-Type": file.httpMetadata?.contentType ?? "" },
          };
        }),
    },
  },
});
