import { env } from "cloudflare:workers";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GestureLinks } from "../features/lists/gesture-links";
import { getSharedList, nameGestures } from "../features/lists/lists";
import { Refused } from "../features/refused";
import { getLocale } from "../locale";
import { useTexts } from "../texts";

const loadSharedList = createServerFn()
  .validator(z.string())
  .handler(async ({ data: token }) => {
    const list = await getSharedList(env.DB, token).catch((error) => {
      throw error instanceof Refused ? notFound() : error;
    });
    return {
      ...list,
      gestures: await nameGestures(env.DB, list.gestures, await getLocale()),
    };
  });

export const Route = createFileRoute("/lists/$token")({
  loader: ({ params }) => loadSharedList({ data: params.token }),
  head: ({ loaderData }) => ({
    meta: loaderData && [
      { title: `${loaderData.name} | SMOG` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SharedList,
});

function SharedList() {
  const { name, notes, gestures } = Route.useLoaderData();
  const t = useTexts();
  return (
    <main>
      <h1>{name}</h1>
      {notes && <p>{notes}</p>}
      {gestures.length === 0 && <p>{t.emptyList}</p>}
      <GestureLinks gestures={gestures} />
    </main>
  );
}
