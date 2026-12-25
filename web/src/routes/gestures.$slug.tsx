import { env } from "cloudflare:workers";
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { z } from "zod";
import { getGesture } from "../features/gestures/gestures";
import { GestureVideo } from "../features/gestures/video";
import {
  AddToList,
  FavoriteButton,
  type Mine,
} from "../features/lists/buttons";
import { getLists } from "../features/lists/lists";
import { SponsorCredit } from "../features/sponsoring/credit";
import { teachingTexts } from "../features/teaching/texts";
import { getLocale } from "../locale";
import { getUser } from "../session";
import { texts, useTexts } from "../texts";

const loadGesture = createServerFn()
  .validator(z.string())
  .handler(async ({ data: slug }) => {
    const locale = await getLocale();
    const found = await getGesture(env.DB, slug, locale);
    if (!found) throw notFound();
    const user = await getUser();
    return {
      ...found,
      locale,
      mine: user && (await loadMine(user.id, found.gesture.slug)),
      // Only teachers see the link. The page checks again.
      notes:
        user && user.role !== "user" ? teachingTexts[locale].notes : undefined,
    };
  });

async function loadMine(userId: string, slug: string): Promise<Mine> {
  const { favorites, lists } = await getLists(env.DB, userId);
  return {
    isFavorite: favorites.includes(slug),
    lists: lists
      .filter((list) => !list.gestures.includes(slug))
      .map(({ id, name }) => ({ id, name })),
  };
}

export const Route = createFileRoute("/gestures/$slug")({
  loader: async ({ params, location }) => {
    const data = await loadGesture({ data: params.slug });
    const { slug } = data.gesture;
    if (slug !== params.slug) {
      // An old link or a printed QR code.
      throw redirect({
        href: `/gestures/${slug}${location.searchStr}`,
        statusCode: 301,
      });
    }
    return data;
  },
  head: ({ loaderData }) => ({
    meta: loaderData && [
      {
        title: `${loaderData.gesture.name} | ${texts[loaderData.locale].title}`,
      },
    ],
  }),
  component: GesturePage,
});

function GesturePage() {
  const { gesture, categories, mine, notes } = Route.useLoaderData();
  const { slug, name, description, keywords, playbackId, sponsor } = gesture;
  const t = useTexts();
  return (
    <main>
      <p>
        <Link to="/">{t.allGestures}</Link>
      </p>
      <h1>{name}</h1>
      <GestureVideo
        key={playbackId}
        label={t.video(name)}
        playbackId={playbackId}
        sponsor={sponsor}
      />
      {sponsor ? (
        <SponsorCredit sponsor={sponsor} />
      ) : (
        <p>
          <Link to="/sponsor" search={{ gesture: slug }}>
            {t.sponsorThis}
          </Link>
        </p>
      )}
      {description && <p>{description}</p>}
      {keywords.length > 0 && (
        <p>
          {t.keywords}: {keywords.join(", ")}
        </p>
      )}
      {categories.length > 0 && (
        <>
          <h2>{t.categories}</h2>
          <ul>
            {categories.map((category) => (
              <li key={category.slug}>
                <Link to="/" search={{ category: category.slug }}>
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <FavoriteButton slug={slug} mine={mine} />
      {mine && <AddToList slug={slug} mine={mine} />}
      {notes && (
        <p>
          <Link to="/gestures/$slug/notes" params={{ slug }}>
            {notes}
          </Link>
        </p>
      )}
      <Share name={name} />
      <details>
        <summary>{t.qr}</summary>
        {/* Lazy, so it only loads when someone opens this. */}
        <img
          loading="lazy"
          src={`/gestures/${slug}/qr.svg`}
          alt={t.qrAlt(name)}
          width={240}
          height={240}
        />
      </details>
      <p>
        {t.courseTip}{" "}
        <a href="https://smog.vlaanderen/volg-een-cursus">{t.courseLink}</a>
      </p>
    </main>
  );
}

function Share({ name }: { name: string }) {
  const t = useTexts();
  const [message, setMessage] = useState("");

  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage(t.copied);
    } catch (error) {
      // Closing the share window is not a problem.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage(`${t.copyFailed} ${url}`);
    }
  };

  return (
    <p>
      <button type="button" onClick={share}>
        {t.share}
      </button>{" "}
      <span role="status">{message}</span>
    </p>
  );
}
