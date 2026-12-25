import { createFileRoute } from "@tanstack/react-router";
import { appLinks } from "../app-links";

export const Route = createFileRoute("/.well-known/apple-app-site-association")(
  { server: { handlers: { GET: () => Response.json(appLinks) } } },
);
