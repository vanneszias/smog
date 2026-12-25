import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { openAdminPage } from "../features/admin/page";
import { useAdminTexts } from "../features/admin/texts";

const loadAdmin = createServerFn().handler(async () => {
  const { admin } = await openAdminPage("/admin");
  return { title: admin };
});

export const Route = createFileRoute("/admin/")({
  loader: () => loadAdmin(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: Admin,
});

function Admin() {
  const a = useAdminTexts();
  return (
    <main>
      <h1>{a.admin}</h1>
      <ul>
        <li>
          <Link to="/admin/gestures">{a.gestures}</Link>
        </li>
        <li>
          <Link to="/admin/categories">{a.categories}</Link>
        </li>
        <li>
          <Link to="/admin/sponsorships">{a.sponsorships}</Link>
        </li>
        <li>
          <Link to="/admin/users">{a.users}</Link>
        </li>
        <li>
          <Link to="/admin/log">{a.log}</Link>
        </li>
      </ul>
    </main>
  );
}
