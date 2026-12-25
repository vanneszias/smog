import { env } from "cloudflare:workers";
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { z } from "zod";
import { listGestures } from "../features/gestures/gestures";
import { saveToList } from "../features/lists/actions";
import { ListEditor } from "../features/lists/editor";
import {
  deleteList,
  getList,
  isMine,
  removeFromList,
  shareList,
  shareUrl,
  stopSharing,
  updateList,
} from "../features/lists/lists";
import { ListChanges } from "../features/lists/rules";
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
      getList(env.DB, isMine(user.id), id).catch((error) => {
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
    await updateList(env.DB, isMine((await requireUser()).id), id, changes);
  });

const takeFromList = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), slug: z.string() }))
  .handler(async ({ data: { id, slug } }) => {
    await removeFromList(env.DB, isMine((await requireUser()).id), id, slug);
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
    await deleteList(env.DB, isMine((await requireUser()).id), id);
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

  return (
    <main>
      <p>
        <Link to="/my-lists">{t.myLists}</Link>
      </p>
      <h1>{name}</h1>
      {notes && <p>{notes}</p>}
      <p role="status">{message}</p>
      {slugs.length === 0 && <p>{t.emptyList}</p>}
      <ListEditor
        name={name}
        notes={notes}
        slugs={slugs}
        gestures={gestures}
        run={run}
        change={(changes) => changeList({ data: { id, changes } })}
        add={(slug) => saveToList({ data: { id, slug } })}
        remove={(slug) => takeFromList({ data: { id, slug } })}
      >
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
      </ListEditor>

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
