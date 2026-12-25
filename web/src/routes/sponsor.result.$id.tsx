import { env } from "cloudflare:workers";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { z } from "zod";
import { orNotFound } from "../features/admin/page";
import { getResult } from "../features/sponsoring/checkout";
import { sponsorTexts, useSponsorTexts } from "../features/sponsoring/texts";
import { getLocale } from "../locale";
import { useTexts } from "../texts";

// Nobody can guess the id, and there is nothing about the person here.
const loadResult = createServerFn()
  .validator(z.string())
  .handler(async ({ data: id }) => {
    const result = await getResult(env.DB, id).catch(orNotFound);
    const { resultTitle } = sponsorTexts[await getLocale()];
    return { ...result, title: `${resultTitle} | SMOG` };
  });

export const Route = createFileRoute("/sponsor/result/$id")({
  loader: ({ params }) => loadResult({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: Result,
});

function Result() {
  const { status, isRenewal } = Route.useLoaderData();
  const router = useRouter();
  const t = useTexts();
  const s = useSponsorTexts();

  // Mollie can tell us a moment later than the visitor comes back.
  useEffect(() => {
    if (status !== "open") return;
    let left = 40;
    const timer = setInterval(() => {
      if (--left <= 0) clearInterval(timer);
      router.invalidate();
    }, 3000);
    return () => clearInterval(timer);
  }, [status, router]);

  return (
    <main>
      <h1>{s.resultTitle}</h1>
      <p role="status">
        {isRenewal && status === "paid" ? s.renewed : s.results[status]}
      </p>
      <p>
        <Link to="/">{t.allGestures}</Link>
      </p>
    </main>
  );
}
