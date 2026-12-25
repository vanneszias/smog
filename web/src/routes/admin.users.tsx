import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { z } from "zod";
import { roles } from "../db/schema";
import type { User } from "../features/account/account";
import { openAdminPage } from "../features/admin/page";
import { useAdminTexts } from "../features/admin/texts";
import { changeRole, deleteUser, findUsers } from "../features/admin/users";
import { requireAdmin } from "../session";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const loadPage = createServerFn().handler(async () => {
  const { users } = await openAdminPage("/admin/users");
  return { title: users };
});

// A POST, because an email address does not belong in an address that gets logged.
const searchUsers = createServerFn({ method: "POST" })
  .validator(z.string().max(254))
  .handler(async ({ data }) => {
    await requireAdmin();
    return findUsers(env.DB, data);
  });

const saveRole = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), role: z.enum(roles) }))
  .handler(async ({ data: { id, role } }) => {
    await changeRole(env.DB, (await requireAdmin()).id, id, role);
  });

const removeUser = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await deleteUser(env.DB, (await requireAdmin()).id, id);
  });

export const Route = createFileRoute("/admin/users")({
  loader: () => loadPage(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: Users,
});

function Users() {
  const t = useTexts();
  const a = useAdminTexts();
  const { run, message } = useAction();
  const [users, setUsers] = useState<User[]>();
  const items = useRef<HTMLUListElement>(null);

  const remove = async ({ id, email }: User) => {
    await run(async () => {
      await removeUser({ data: id });
      setUsers((shown) => shown?.filter((user) => user.id !== id));
    }, t.removed(email));
    items.current?.focus(); // the button is gone
  };

  return (
    <main>
      <p>
        <Link to="/admin">{a.admin}</Link>
      </p>
      <h1>{a.users}</h1>
      <search>
        <form
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            const data = String(new FormData(event.currentTarget).get("q"));
            run(async () => setUsers(await searchUsers({ data })));
          }}
        >
          <label htmlFor="q">{a.searchUsers}</label>{" "}
          <input id="q" name="q" type="search" maxLength={254} />{" "}
          <button type="submit">{t.search}</button>
        </form>
      </search>
      <p role="status">{message || (users?.length === 0 && a.noUsers)}</p>
      <ul ref={items} tabIndex={-1}>
        {users?.map((user) => (
          <li key={user.id}>
            <fieldset>
              <legend>{user.email}</legend>
              {user.name && <p>{user.name}</p>}
              <form
                method="post"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const role = String(form.get("role")) as User["role"];
                  run(() => saveRole({ data: { id: user.id, role } }), t.saved);
                }}
              >
                <label>
                  {a.role}{" "}
                  <select name="role" defaultValue={user.role}>
                    {Object.entries(a.roles).map(([role, name]) => (
                      <option key={role} value={role}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>{" "}
                <button type="submit">{t.save}</button>
              </form>
              <details>
                <summary>{t.remove(user.email)}</summary>
                <p>{a.deleteUserHelp}</p>
                <button type="button" onClick={() => remove(user)}>
                  {a.sure}
                </button>
              </details>
            </fieldset>
          </li>
        ))}
      </ul>
    </main>
  );
}
