import start from "@tanstack/react-start/server-entry";
import api from "./api/app";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const answer = pathname.startsWith("/api/")
      ? await api.fetch(request, env, ctx)
      : await start.fetch(request);

    const response = new Response(answer.body, answer);
    const { headers } = response;
    // A page can hold someone's name and lists, so nobody else may keep it.
    if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
    // Other sites never see the address, so a view link stays secret.
    headers.set("Referrer-Policy", "same-origin");
    if (env.NOINDEX === "true") headers.set("X-Robots-Tag", "noindex");
    return response;
  },
} satisfies ExportedHandler<Env>;
