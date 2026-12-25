import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { listCategories } from "../features/admin/categories";
import { GestureForm } from "../features/admin/gesture-form";
import { createGesture } from "../features/admin/gestures";
import { canUpload } from "../features/admin/mux";
import { openAdminPage } from "../features/admin/page";
import { GestureInput } from "../features/admin/rules";
import { useAdminTexts } from "../features/admin/texts";
import { requireAdmin } from "../session";

const loadForm = createServerFn().handler(async () => {
  const { newGesture } = await openAdminPage("/admin/gestures/new");
  return {
    title: newGesture,
    categories: await listCategories(env.DB),
    canUpload: canUpload(),
  };
});

const makeGesture = createServerFn({ method: "POST" })
  .validator(GestureInput)
  .handler(async ({ data }) =>
    createGesture(env.DB, (await requireAdmin()).id, data),
  );

export const Route = createFileRoute("/admin/gestures/new")({
  loader: () => loadForm(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: NewGesture,
});

function NewGesture() {
  const { categories, canUpload } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const a = useAdminTexts();
  return (
    <main>
      <p>
        <Link to="/admin/gestures">{a.gestures}</Link>
      </p>
      <h1>{a.newGesture}</h1>
      <GestureForm
        categories={categories}
        canUpload={canUpload}
        save={async (data) => {
          const id = await makeGesture({ data });
          await navigate({ to: "/admin/gestures/$id", params: { id } });
        }}
      />
    </main>
  );
}
