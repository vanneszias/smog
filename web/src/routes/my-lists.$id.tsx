import { env } from "cloudflare:workers";
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { useRef } from "react";
import { z } from "zod";
import { listGestures } from "../features/gestures/gestures";
import { saveToList } from "../features/lists/actions";
import {
  deleteList,
  getList,
  removeFromList,
  shareList,
  shareUrl,
  stopSharing,
  updateList,
} from "../features/lists/lists";
import { ListChanges, maxName, maxNotes } from "../features/lists/rules";
import { Refused } from "../features/refused";
import { getUser, requireUser } from "../session";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const loadList = createServerFn()
  .validator(z.string())
  .handler(async ({ data: id }) => {
    const user = await getUser();
    if (!user) {
      throw redirect({ to: "/sign-in", search: { back: `/my-lists/${id}` } });
    }
    const [list, { gestures }] = await Promise.all([
      getList(env.DB, user.id, id).catch((error) => {
        throw error instanceof Refused ? notFound() : error;
      }),
      listGestures(env.DB, user.locale),
    ]);
    return {
      name: list.name,
      notes: list.notes,
      slugs: list.gestures,
      gestures: gestures.map(({ slug, name }) => ({ slug, name })),
      shareUrl: list.shareToken && shareUrl(list.shareToken, getRequestUrl()),
    };
  });

const changeList = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), changes: ListChanges }))
  .handler(async ({ data: { id, changes } }) => {
    await updateList(env.DB, (await requireUser()).id, id, changes);
  });

const takeFromList = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), slug: z.string() }))
  .handler(async ({ data: { id, slug } }) => {
    await removeFromList(env.DB, (await requireUser()).id, id, slug);
  });

const setShared = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), isShared: z.boolean() }))
  .handler(async ({ data: { id, isShared } }) => {
    const change = isShared ? shareList : stopSharing;
    await change(env.DB, (await requireUser()).id, id);
  });

const removeList = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await deleteList(env.DB, (await requireUser()).id, id);
  });

export const Route = createFileRoute("/my-lists/$id")({
  loader: ({ params }) => loadList({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.name} | SMOG` }],
  }),
  component: MyList,
});

function MyList() {
  const { id } = Route.useParams();
  const { name, notes, slugs, gestures, shareUrl } = Route.useLoaderData();
  const t = useTexts();
  const { run, message } = useAction();
  const navigate = Route.useNavigate();
  const items = useRef<HTMLOListElement>(null);
  const isMoving = useRef(false);
  const nameOf = (slug: string) =>
    gestures.find((gesture) => gesture.slug === slug)?.name ?? slug;

  // Swaps two gestures. The button keeps the focus, so you can press it again.
  const move = async (button: HTMLElement, from: number, to: number) => {
    const slug = slugs[from];
    const other = slugs[to];
    if (!slug || !other) return; // already the first or the last
    if (isMoving.current) return; // the page still shows the old order
    isMoving.current = true;
    const order = slugs.with(from, other).with(to, slug);
    await run(
      () => changeList({ data: { id, changes: { gestures: order } } }),
      t.moved(nameOf(slug), to + 1),
    );
    isMoving.current = false;
    button.focus();
  };

  // The button goes away too, so the focus moves to the list.
  const remove = async (slug: string) => {
    await run(
      () => takeFromList({ data: { id, slug } }),
      t.removed(nameOf(slug)),
    );
    items.current?.focus();
  };

  return (
    <main>
      <p>
        <Link to="/my-lists">{t.myLists}</Link>
      </p>
      <h1>{name}</h1>
      {notes && <p>{notes}</p>}
      <p role="status">{message}</p>
      {slugs.length === 0 && <p>{t.emptyList}</p>}
      <ol ref={items} tabIndex={-1}>
        {slugs.map((slug, place) => (
          <li key={slug}>
            <Link to="/gestures/$slug" params={{ slug }}>
              {nameOf(slug)}
            </Link>{" "}
            <button
              type="button"
              aria-label={t.moveUp(nameOf(slug))}
              aria-disabled={place === 0}
              onClick={(event) => move(event.currentTarget, place, place - 1)}
            >
              ↑
            </button>{" "}
            <button
              type="button"
              aria-label={t.moveDown(nameOf(slug))}
              aria-disabled={place === slugs.length - 1}
              onClick={(event) => move(event.currentTarget, place, place + 1)}
            >
              ↓
            </button>{" "}
            <button
              type="button"
              aria-label={t.remove(nameOf(slug))}
              onClick={() => remove(slug)}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const slug = String(new FormData(event.currentTarget).get("slug"));
          run(() => saveToList({ data: { id, slug } }), t.added(name));
        }}
      >
        <label htmlFor="slug">{t.addGesture}</label>{" "}
        <select id="slug" name="slug">
          {gestures
            .filter(({ slug }) => !slugs.includes(slug))
            .map(({ slug, name }) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
        </select>{" "}
        <button type="submit">{t.add}</button>
      </form>

      <h2>{t.shareList}</h2>
      <p>{t.shareListHelp}</p>
      {shareUrl && (
        <p>
          <label htmlFor="link">{t.link}</label>{" "}
          <input id="link" readOnly value={shareUrl} />{" "}
          <button
            type="button"
            onClick={() =>
              run(() => navigator.clipboard.writeText(shareUrl), t.copied)
            }
          >
            {t.copyLink}
          </button>
        </p>
      )}
      <button
        type="button"
        onClick={() =>
          run(() => setShared({ data: { id, isShared: !shareUrl } }))
        }
      >
        {shareUrl ? t.stopSharing : t.makeLink}
      </button>

      <h2>{t.editList}</h2>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const form = Object.fromEntries(new FormData(event.currentTarget));
          run(
            () =>
              changeList({ data: { id, changes: ListChanges.parse(form) } }),
            t.saved,
          );
        }}
      >
        <p>
          <label htmlFor="name">{t.name}</label>{" "}
          <input
            id="name"
            name="name"
            maxLength={maxName}
            defaultValue={name}
            required
          />
        </p>
        <p>
          <label htmlFor="notes">{t.notes}</label>{" "}
          <textarea
            id="notes"
            name="notes"
            maxLength={maxNotes}
            defaultValue={notes}
          />
        </p>
        <button type="submit">{t.save}</button>
      </form>

      <details>
        <summary>{t.deleteList}</summary>
        <p>{t.deleteListHelp}</p>
        <button
          type="button"
          onClick={() =>
            run(async () => {
              await removeList({ data: id });
              await navigate({ to: "/my-lists" });
            })
          }
        >
          {t.deleteListSure}
        </button>
      </details>
    </main>
  );
}
