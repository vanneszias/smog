import { createFileRoute } from "@tanstack/react-router";
import { endTrip } from "../features/account/provider-sign-in";

/** Google sends people back here. This address is in the console of Google. */
export const Route = createFileRoute("/sign-in_/google/callback")({
  server: {
    handlers: { GET: ({ request }) => endTrip(request, "google") },
  },
});
