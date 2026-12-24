import {
  createRootRoute,
  HeadContent,
  Link,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import { getLocale } from "../locale";
import { texts, useTexts } from "../texts";

const loadLocale = createServerFn().handler(() => getLocale());

export const Route = createRootRoute({
  loader: () => loadLocale(),
  staleTime: Number.POSITIVE_INFINITY, // a new language reloads the page
  head: ({ loaderData = "nl" }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: texts[loaderData].title },
    ],
  }),
  shellComponent: Document,
  notFoundComponent: NotFound,
});

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang={Route.useLoaderData()}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Footer />
        <Scripts />
      </body>
    </html>
  );
}

function Footer() {
  const locale = Route.useLoaderData();
  const { href } = useLocation();
  return (
    <footer>
      <form
        method="post"
        action="/language"
        aria-label={useTexts().chooseLanguage}
      >
        <input type="hidden" name="back" value={href} />
        {Object.entries(texts).map(([code, { language }]) => (
          <button
            key={code}
            type="submit"
            name="locale"
            value={code}
            lang={code}
            aria-current={code === locale}
          >
            {language}
          </button>
        ))}
      </form>
    </footer>
  );
}

function NotFound() {
  const t = useTexts();
  return (
    <main>
      <h1>{t.notFound}</h1>
      <p>{t.notFoundHelp}</p>
      <p>
        <Link to="/">{t.allGestures}</Link>
      </p>
    </main>
  );
}
