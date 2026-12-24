import { createFileRoute } from "@tanstack/react-router";
import { safeBack } from "../back";
import { updateUser } from "../features/account/account";
import { locales } from "../locales";
import { getUser } from "../session";

/** The form in the footer. Remembers the language and goes back to the page. */
export const Route = createFileRoute("/language")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData().catch(() => new FormData());
        const locale = locales.find((l) => l === form.get("locale"));
        if (!locale) return new Response("Unknown language", { status: 400 });

        const user = await getUser();
        if (user) await updateUser(user.id, { locale });

        return new Response(null, {
          status: 303,
          headers: {
            Location: safeBack(String(form.get("back") ?? "/"), request.url),
            "Set-Cookie": `locale=${locale}; Path=/; Max-Age=31536000; SameSite=Lax; Secure; HttpOnly`,
          },
        });
      },
    },
  },
});
