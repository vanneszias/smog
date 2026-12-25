import { createFileRoute } from "@tanstack/react-router";
import { startTrip } from "../features/account/provider-sign-in";
import { providers } from "../features/account/rules";
import { getLocale } from "../locale";

/** The buttons on the page to sign in. Off to Google or Apple. */
export const Route = createFileRoute("/sign-in_/$provider")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const provider = providers.find((p) => p === params.provider);
        if (!provider) return new Response("Not found", { status: 404 });
        const back = new URL(request.url).searchParams.get("back");
        return startTrip(request, {
          provider,
          locale: await getLocale(),
          back: back ?? "/favorites",
        });
      },
    },
  },
});
