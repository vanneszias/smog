import { env } from "cloudflare:workers";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { createList, getLists } from "../features/lists/lists";
import { maxName, maxNotes, NewList } from "../features/lists/rules";
import { getUser, requireUser } from "../session";
import { pageTitle, useTexts } from "../texts";
import { useAction } from "../use-action";

const loadLists = createServerFn().handler(async () => {
  const user = await getUser();
  if (!user) throw redirect({ to: "/sign-in", search: { back: "/my-lists" } });
  const { lists } = await getLists(env.DB, user.id);
  return lists.map(({ id, name, gestures }) => ({
    id,
    name,
    count: gestures.length,
  }));
});

const makeList = createServerFn({ method: "POST" })
  .validator(NewList)
  .handler(async ({ data }) => {
    const { id } = await createList(env.DB, (await requireUser()).id, data);
    return id;
  });

export const Route = createFileRoute("/my-lists/")({
  loader: () => loadLists(),
  head: ({ matches }) => ({ meta: [pageTitle(matches, (t) => t.myLists)] }),
  component: MyLists,
});

function MyLists() {
  const lists = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const t = useTexts();
  const { run, message } = useAction();
  return (
    <main>
      <h1>{t.myLists}</h1>
      {lists.length === 0 && <p>{t.noLists}</p>}
      <ul>
        {lists.map(({ id, name, count }) => (
          <li key={id}>
            <Link to="/my-lists/$id" params={{ id }}>
              {name}
            </Link>{" "}
            ({t.count(count)})
          </li>
        ))}
      </ul>
      <h2>{t.newList}</h2>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const form = Object.fromEntries(new FormData(event.currentTarget));
          run(async () => {
            const id = await makeList({ data: NewList.parse(form) });
            await navigate({ to: "/my-lists/$id", params: { id } });
          });
        }}
      >
        <p>
          <label htmlFor="name">{t.name}</label>{" "}
          <input id="name" name="name" maxLength={maxName} required />
        </p>
        <p>
          <label htmlFor="notes">{t.notes}</label>{" "}
          <textarea id="notes" name="notes" maxLength={maxNotes} />
        </p>
        <button type="submit">{t.createList}</button>
      </form>
      <p role="alert">{message}</p>
    </main>
  );
}
