import {
  createRootRoute,
  HeadContent,
  Link,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import { LegalLinks } from "../features/legal/page";
import { useJoinGuestFavorites } from "../features/lists/guest-favorites";
import { teachingTexts } from "../features/teaching/texts";
import { getLocale } from "../locale";
import { getUser } from "../session";
import { texts, useTexts } from "../texts";

const loadVisitor = createServerFn().handler(async () => {
  const [locale, user] = await Promise.all([getLocale(), getUser()]);
  const role = user?.role;
  const isTeacher = role === "teacher" || role === "admin";
  // The text comes along, so other visitors do not load the texts for teachers.
  return { locale, role, lessons: isTeacher && teachingTexts[locale].lessons };
});

export const Route = createRootRoute({
  loader: () => loadVisitor(),
  staleTime: Number.POSITIVE_INFINITY, // a new language reloads the page
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: texts[loaderData?.locale ?? "nl"].title },
    ],
  }),
  shellComponent: Document,
  notFoundComponent: NotFound,
});

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang={Route.useLoaderData().locale}>
      <head>
        <HeadContent />
      </head>
      <body>
        <Header />
        {children}
        <Footer />
        <Scripts />
      </body>
    </html>
  );
}

function Header() {
  const { role, lessons } = Route.useLoaderData();
  const isSignedIn = Boolean(role);
  const t = useTexts();
  useJoinGuestFavorites(isSignedIn);
  return (
    <header>
      <nav aria-label={t.menu}>
        <ul>
          <li>
            <Link to="/">{t.gestures}</Link>
          </li>
          <li>
            <Link to="/favorites">{t.favorites}</Link>
          </li>
          <li>
            <Link to="/my-lists">{t.myLists}</Link>
          </li>
          {lessons && (
            <li>
              <Link to="/lessons">{lessons}</Link>
            </li>
          )}
          {role === "admin" && (
            <li>
              <Link to="/admin">Admin</Link>
            </li>
          )}
          <li>
            {isSignedIn ? (
              <Link to="/account">{t.account}</Link>
            ) : (
              <Link to="/sign-in">{t.signIn}</Link>
            )}
          </li>
        </ul>
      </nav>
    </header>
  );
}

function Footer() {
  const { locale } = Route.useLoaderData();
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
      <LegalLinks />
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
