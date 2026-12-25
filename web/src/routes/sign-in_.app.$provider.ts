import { createFileRoute } from "@tanstack/react-router";
import { startTrip } from "../features/account/provider-sign-in";
import { providers } from "../features/account/rules";
import { locales } from "../locales";

/** The apps open this in a browser. It ends on `smog://sign-in`. See api/account.ts. */
export const Route = createFileRoute("/sign-in_/app/$provider")({
  server: {
    handlers: {
      GET: ({ request, params }) => {
        const provider = providers.find((p) => p === params.provider);
        if (!provider) return new Response("Not found", { status: 404 });
        const { searchParams } = new URL(request.url);
        return startTrip(request, {
          provider,
          locale: locales.find((l) => l === searchParams.get("locale")) ?? "nl",
          challenge: searchParams.get("challenge") ?? "",
        });
      },
    },
  },
});
