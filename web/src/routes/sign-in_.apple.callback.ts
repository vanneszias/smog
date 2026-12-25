import { createFileRoute } from "@tanstack/react-router";
import { endTrip } from "../features/account/provider-sign-in";

/**
 * Apple sends people back here, with a POST from its own site. So no cookie of ours comes
 * along, except the one from provider-sign-in.ts. That one says this browser started it.
 */
export const Route = createFileRoute("/sign-in_/apple/callback")({
  server: {
    handlers: { POST: ({ request }) => endTrip(request, "apple") },
  },
});
