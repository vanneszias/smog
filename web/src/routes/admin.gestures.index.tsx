import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { listAllGestures } from "../features/admin/gestures";
import { openAdminPage } from "../features/admin/page";
import { normalizeText } from "../features/admin/slugs";
import { useAdminTexts } from "../features/admin/texts";
import { useTexts } from "../texts";

type Search = { q?: string; unpublished?: true };

const loadGestures = createServerFn().handler(async () => {
  const { gestures } = await openAdminPage("/admin/gestures");
  return { title: gestures, gestures: await listAllGestures(env.DB) };
});

export const Route = createFileRoute("/admin/gestures/")({
  validateSearch: ({ q, unpublished }): Search => ({
    q: q ? String(q) : undefined,
    unpublished: unpublished ? true : undefined,
  }),
  loader: () => loadGestures(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: Gestures,
});

function Gestures() {
  const { gestures } = Route.useLoaderData();
  const { q = "", unpublished } = Route.useSearch();
  const navigate = Route.useNavigate();
  const t = useTexts();
  const a = useAdminTexts();
  const shown = gestures.filter(
    ({ name, published }) =>
      normalizeText(name).includes(normalizeText(q)) &&
      !(unpublished && published),
  );
  return (
    <main>
      <p>
        <Link to="/admin">{a.admin}</Link>
      </p>
      <h1>{a.gestures}</h1>
      <p>
        <Link to="/admin/gestures/new">{a.newGesture}</Link>
      </p>
      <search>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            navigate({
              search: {
                q: String(data.get("q")) || undefined,
                unpublished: data.has("unpublished") || undefined,
              },
            });
          }}
        >
          <label htmlFor="q">{a.filter}</label>{" "}
          <input id="q" name="q" type="search" defaultValue={q} />{" "}
          <label>
            <input
              type="checkbox"
              name="unpublished"
              value="true"
              defaultChecked={unpublished}
            />{" "}
            {a.onlyUnpublished}
          </label>{" "}
          <button type="submit">{t.search}</button>
        </form>
      </search>
      <p role="status">{t.count(shown.length)}</p>
      <ul>
        {shown.map(({ id, name, published }) => (
          <li key={id}>
            <Link to="/admin/gestures/$id" params={{ id }}>
              {name}
            </Link>
            {!published && ` (${a.unpublished})`}
          </li>
        ))}
      </ul>
    </main>
  );
}
