import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { listGestures } from "../features/gestures/gestures";
import { rankGestures } from "../features/gestures/ranking";
import { getLocale } from "../locale";
import { useTexts } from "../texts";

type Search = { q?: string; category?: string };

const loadHome = createServerFn()
  .validator(
    z.object({ q: z.string().optional(), category: z.string().optional() }),
  )
  .handler(async ({ data: { q, category } }) => {
    const locale = await getLocale();
    const { gestures, categories } = await listGestures(env.DB, locale);
    const inCategory = category
      ? gestures.filter((g) => g.categories.includes(category))
      : gestures;
    const found = q?.trim()
      ? rankGestures(inCategory, categories, q, locale)
      : inCategory;
    return {
      gestures: found.map(({ slug, name }) => ({ slug, name })),
      categories,
    };
  });

export const Route = createFileRoute("/")({
  validateSearch: ({ q, category }: Search): Search => ({ q, category }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => loadHome({ data: deps }),
  component: Home,
});

function Home() {
  const { gestures, categories } = Route.useLoaderData();
  const { q, category } = Route.useSearch();
  const navigate = Route.useNavigate();
  const t = useTexts();

  const timer = useRef(0);
  const form = useRef<HTMLFormElement>(null);
  const search = (form: HTMLFormElement, wait: number) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const data = new FormData(form);
      navigate({
        search: {
          q: String(data.get("q")) || undefined,
          category: String(data.get("category")) || undefined,
        },
        replace: true,
        resetScroll: false,
      });
    }, wait);
  };

  useEffect(() => {
    // Someone may type before the page is ready. Search for that too.
    const input = form.current?.elements.namedItem("q") as HTMLInputElement;
    if (input.value !== input.defaultValue) form.current?.requestSubmit();
    return () => clearTimeout(timer.current);
  }, []);

  return (
    <main>
      <h1>{t.title}</h1>
      <p>{t.intro}</p>
      <search>
        {/* Without JavaScript this is a normal form. */}
        <form
          ref={form}
          onChange={(event) => search(event.currentTarget, 250)}
          onSubmit={(event) => {
            event.preventDefault();
            search(event.currentTarget, 0);
          }}
        >
          <p>
            <label htmlFor="q">{t.searchLabel}</label>{" "}
            <input
              id="q"
              name="q"
              type="search"
              maxLength={100}
              defaultValue={q}
            />{" "}
            <label htmlFor="category">{t.category}</label>{" "}
            <select id="category" name="category" defaultValue={category}>
              <option value="">{t.allCategories}</option>
              {categories.map(({ slug, name }) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </select>{" "}
            <button type="submit">{t.search}</button>
          </p>
        </form>
      </search>
      <p role="status">
        {gestures.length ? t.count(gestures.length) : t.nothing}
      </p>
      <ul>
        {gestures.map(({ slug, name }) => (
          <li key={slug}>
            <Link to="/gestures/$slug" params={{ slug }}>
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
