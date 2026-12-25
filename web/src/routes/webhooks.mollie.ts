import { createFileRoute } from "@tanstack/react-router";
import { answerWebhook } from "../features/sponsoring/webhook";

/** The address of the old app. Payments from then still use it, so never redirect it. */
export const Route = createFileRoute("/webhooks/mollie")({
  server: { handlers: { POST: ({ request }) => answerWebhook(request) } },
});
