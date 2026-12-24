import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { GestureLinks } from "../features/lists/gesture-links";
import { readGuestFavorites } from "../features/lists/guest-favorites";
import { getLists, nameGestures } from "../features/lists/lists";
import { Slugs } from "../features/lists/rules";
import { getLocale } from "../locale";
import { getUser } from "../session";
import { pageTitle, useTexts } from "../texts";

const loadFavorites = createServerFn().handler(async () => {
  const user = await getUser();
  if (!user) return null;
  const { favorites } = await getLists(env.DB, user.id);
  return nameGestures(env.DB, favorites, user.locale);
});

// POST, because all slugs together can be too long for an address.
const nameGuestFavorites = createServerFn({ method: "POST" })
  .validator(Slugs)
  .handler(async ({ data }) => nameGestures(env.DB, data, await getLocale()));

export const Route = createFileRoute("/favorites")({
  loader: () => loadFavorites(),
  head: ({ matches }) => ({ meta: [pageTitle(matches, (t) => t.favorites)] }),
  component: Favorites,
});

function Favorites() {
  const mine = Route.useLoaderData();
  const t = useTexts();
  const isGuest = !mine;
  const [guest, setGuest] = useState<typeof mine>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!isGuest) return;
    nameGuestFavorites({ data: readGuestFavorites() }).then(setGuest, () =>
      setMessage(t.failed),
    );
  }, [isGuest, t]);

  const gestures = mine ?? guest; // nothing yet while a guest's names load
  return (
    <main>
      <h1>{t.favorites}</h1>
      {isGuest && (
        <p>
          {t.guestFavorites}{" "}
          <Link to="/sign-in" search={{ back: "/favorites" }}>
            {t.signIn}
          </Link>
        </p>
      )}
      <p role="status">
        {message}
        {gestures?.length === 0 && t.noFavorites}
      </p>
      <GestureLinks gestures={gestures ?? []} />
    </main>
  );
}
