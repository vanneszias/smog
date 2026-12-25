import { env } from "cloudflare:workers";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { answerFile, openForTeacher } from "../features/teaching/guard";
import { getDrawing } from "../features/teaching/notes";
import { Place } from "../features/teaching/rules";

export const Route = createFileRoute("/gestures/$slug_/drawings/$place")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        answerFile(async () => {
          await openForTeacher(new URL(request.url).pathname);
          const place = Place.safeParse(params.place);
          if (!place.success) throw notFound();
          const file = await getDrawing(env, params.slug, place.data);
          return {
            body: file.body,
            headers: { "Content-Type": file.httpMetadata?.contentType ?? "" },
          };
        }),
    },
  },
});
