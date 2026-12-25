import { createFileRoute } from "@tanstack/react-router";

/** Tells iPhones which links open in the app. The values are in docs/moving.md. */
export const Route = createFileRoute("/.well-known/apple-app-site-association")(
  {
    server: {
      handlers: {
        GET: () =>
          Response.json({
            applinks: {
              details: [
                {
                  appIDs: ["96XKP6MU2A.be.zias.smog"],
                  components: [{ "/": "/gestures/*" }, { "/": "/lists/*" }],
                },
              ],
            },
          }),
      },
    },
  },
);
