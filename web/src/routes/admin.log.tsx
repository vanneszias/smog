import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getLog } from "../features/admin/log";
import { openAdminPage } from "../features/admin/page";
import { useAdminTexts } from "../features/admin/texts";
import { getLocale } from "../locale";

const loadLog = createServerFn().handler(async () => {
  const { log } = await openAdminPage("/admin/log");
  const { format } = new Intl.DateTimeFormat(await getLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Brussels",
  });
  const entries = await getLog(env.DB);
  return {
    title: log,
    entries: entries.map((entry) => ({
      ...entry,
      when: format(entry.createdAt),
    })),
  };
});

export const Route = createFileRoute("/admin/log")({
  loader: () => loadLog(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: Log,
});

function Log() {
  const { entries } = Route.useLoaderData();
  const a = useAdminTexts();
  return (
    <main>
      <p>
        <Link to="/admin">{a.admin}</Link>
      </p>
      <h1>{a.log}</h1>
      {entries.length === 0 && <p>{a.emptyLog}</p>}
      <table>
        <thead>
          <tr>
            <th scope="col">{a.when}</th>
            <th scope="col">{a.who}</th>
            <th scope="col">{a.what}</th>
            <th scope="col">{a.target}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ id, when, who, action, target }) => (
            <tr key={id}>
              <td>{when}</td>
              <td>{who ?? a.gone}</td>
              <td>{a.actions[action]}</td>
              <td>{target}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
