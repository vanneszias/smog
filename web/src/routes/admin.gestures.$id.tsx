import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useRef } from "react";
import { z } from "zod";
import { listCategories } from "../features/admin/categories";
import { GestureForm } from "../features/admin/gesture-form";
import {
  deleteGesture,
  getEditedGesture,
  updateGesture,
} from "../features/admin/gestures";
import { canUpload } from "../features/admin/mux";
import { openAdminPage, orNotFound } from "../features/admin/page";
import { GestureInput } from "../features/admin/rules";
import { useAdminTexts } from "../features/admin/texts";
import { GestureVideo } from "../features/gestures/video";
import { requireAdmin } from "../session";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const loadGesture = createServerFn()
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await openAdminPage(`/admin/gestures/${id}`);
    const [gesture, categories] = await Promise.all([
      getEditedGesture(env.DB, id).catch(orNotFound),
      listCategories(env.DB),
    ]);
    return { gesture, categories, canUpload: canUpload() };
  });

const saveGesture = createServerFn({ method: "POST" })
  .validator(
    z.object({ id: z.string(), updatedAt: z.number(), input: GestureInput }),
  )
  .handler(async ({ data: { id, updatedAt, input } }) =>
    updateGesture(env.DB, (await requireAdmin()).id, id, updatedAt, input),
  );

const removeGesture = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await deleteGesture(env.DB, (await requireAdmin()).id, id);
  });

export const Route = createFileRoute("/admin/gestures/$id")({
  loader: ({ params }) => loadGesture({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: loaderData && [
      { title: `${loaderData.gesture.texts.nl?.name} | SMOG` },
    ],
  }),
  component: EditGesture,
  remountDeps: ({ params }) => params,
});

function EditGesture() {
  const { gesture, categories, canUpload } = Route.useLoaderData();
  const { id, playbackId } = gesture;
  const name = gesture.texts.nl?.name ?? "";
  const navigate = Route.useNavigate();
  const t = useTexts();
  const a = useAdminTexts();
  const { run, message } = useAction();
  // Of what is in the form. The loader can already know a newer one.
  const updatedAt = useRef(gesture.updatedAt);
  return (
    <main>
      <p>
        <Link to="/admin/gestures">{a.gestures}</Link>
      </p>
      <h1>{name}</h1>
      <GestureForm
        gesture={gesture}
        categories={categories}
        canUpload={canUpload}
        save={async (input) => {
          updatedAt.current = await saveGesture({
            data: { id, updatedAt: updatedAt.current, input },
          });
        }}
      >
        {playbackId && (
          <GestureVideo
            key={playbackId}
            label={t.video(name)}
            playbackId={playbackId}
          />
        )}
      </GestureForm>
      <details>
        <summary>{a.deleteGesture}</summary>
        <p>{a.deleteGestureHelp}</p>
        <button
          type="button"
          onClick={() =>
            run(async () => {
              await removeGesture({ data: id });
              await navigate({ to: "/admin/gestures" });
            })
          }
        >
          {a.sure}
        </button>
        <p role="alert">{message}</p>
      </details>
    </main>
  );
}
