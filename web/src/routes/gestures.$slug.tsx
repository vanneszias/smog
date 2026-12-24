import { env } from "cloudflare:workers";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getGesture } from "../features/gestures/gestures";
import { GestureVideo } from "../features/gestures/video";

const loadGesture = createServerFn()
  .validator(z.string())
  .handler(async ({ data: slug }) => {
    const gesture = await getGesture(env.DB, slug, "nl");
    if (!gesture) throw notFound();
    return gesture;
  });

export const Route = createFileRoute("/gestures/$slug")({
  loader: ({ params }) => loadGesture({ data: params.slug }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.name} | SMOG-gebaren`
          : "Niet gevonden | SMOG-gebaren",
      },
    ],
  }),
  component: GesturePage,
});

function GesturePage() {
  const { name, description, keywords, playbackId } = Route.useLoaderData();
  return (
    <main>
      <p>
        <Link to="/">Alle gebaren</Link>
      </p>
      <h1>{name}</h1>
      <GestureVideo key={playbackId} name={name} playbackId={playbackId} />
      {description && <p>{description}</p>}
      {keywords.length > 0 && <p>Trefwoorden: {keywords.join(", ")}</p>}
    </main>
  );
}
