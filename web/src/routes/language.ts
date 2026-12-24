import { createFileRoute } from "@tanstack/react-router";
import { locales } from "../db/schema";

/** The form in the footer. Remembers the language and goes back to the page. */
export const Route = createFileRoute("/language")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData().catch(() => new FormData());
        const locale = locales.find((l) => l === form.get("locale"));
        if (!locale) return new Response("Unknown language", { status: 400 });

        // Never send someone to another site.
        const home = new URL("/", request.url);
        const back = URL.parse(String(form.get("back")), home);
        return new Response(null, {
          status: 303,
          headers: {
            Location: back?.origin === home.origin ? back.href : home.href,
            "Set-Cookie": `locale=${locale}; Path=/; Max-Age=31536000; SameSite=Lax; Secure; HttpOnly`,
          },
        });
      },
    },
  },
});
