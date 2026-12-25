import start from "@tanstack/react-start/server-entry";
import api from "./api/app";
import { jobs } from "./jobs";
import { newAddress } from "./old-addresses";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isRead = request.method === "GET" || request.method === "HEAD";
    const location = isRead && newAddress(url);
    const answer = location
      ? new Response(null, { status: 301, headers: { Location: location } })
      : url.pathname.startsWith("/api/")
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

  async scheduled({ cron }, env) {
    const job = jobs[cron];
    if (!job) throw new Error(`No job for ${cron}`);
    await job(env);
  },
} satisfies ExportedHandler<Env>;
