import start from "@tanstack/react-start/server-entry";
import api from "./api/app";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const answer = pathname.startsWith("/api/")
      ? await api.fetch(request, env, ctx)
      : await start.fetch(request);
    if (env.NOINDEX !== "true") return answer;

    const response = new Response(answer.body, answer);
    response.headers.set("X-Robots-Tag", "noindex");
    return response;
  },
} satisfies ExportedHandler<Env>;
