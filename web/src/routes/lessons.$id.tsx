import { env } from "cloudflare:workers";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { listGestures } from "../features/gestures/gestures";
import { ListEditor } from "../features/lists/editor";
import { GestureLinks } from "../features/lists/gesture-links";
import {
  addToList,
  deleteList,
  removeFromList,
  updateList,
} from "../features/lists/lists";
import { ListChanges } from "../features/lists/rules";
import { Refused } from "../features/refused";
import { openForTeacher } from "../features/teaching/guard";
import { canChange, getLesson, mayChange } from "../features/teaching/lessons";
import { useTeachingTexts } from "../features/teaching/texts";
import { requireTeacher } from "../session";
import { useAction } from "../use-action";

const loadLesson = createServerFn()
  .validator(z.string())
  .handler(async ({ data: id }) => {
    const user = await openForTeacher(`/lessons/${id}`);
    const [lesson, { gestures }] = await Promise.all([
      getLesson(env.DB, id).catch((error) => {
        throw error instanceof Refused ? notFound() : error;
      }),
      listGestures(env.DB, user.locale),
    ]);
    return {
      name: lesson.name,
      notes: lesson.notes,
      slugs: lesson.gestures,
      gestures: gestures.map(({ slug, name }) => ({ slug, name })),
      isMine: mayChange(user, lesson),
    };
  });

const changeLesson = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), changes: ListChanges }))
  .handler(async ({ data: { id, changes } }) => {
    await updateList(env.DB, canChange(await requireTeacher()), id, changes);
  });

const Gesture = z.object({ id: z.string(), slug: z.string() });

const addGesture = createServerFn({ method: "POST" })
  .validator(Gesture)
  .handler(async ({ data: { id, slug } }) => {
    await addToList(env.DB, canChange(await requireTeacher()), id, slug);
  });

const removeGesture = createServerFn({ method: "POST" })
  .validator(Gesture)
  .handler(async ({ data: { id, slug } }) => {
    await removeFromList(env.DB, canChange(await requireTeacher()), id, slug);
  });

const deleteLesson = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await deleteList(env.DB, canChange(await requireTeacher()), id);
  });

export const Route = createFileRoute("/lessons/$id")({
  loader: ({ params }) => loadLesson({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.name} | SMOG` }],
  }),
  component: Lesson,
});

function Lesson() {
  const { id } = Route.useParams();
  const { name, notes, slugs, gestures, isMine } = Route.useLoaderData();
  const teaching = useTeachingTexts();
  const { run, message } = useAction();
  const navigate = Route.useNavigate();
  return (
    <main>
      <p>
        <Link to="/lessons">{teaching.lessons}</Link>
      </p>
      <h1>{name}</h1>
      {notes && <p>{notes}</p>}
      <ul>
        <li>
          <a href={`/lessons/${id}/pdf`}>{teaching.pdf}</a>
        </li>
        <li>
          <a href={`/lessons/${id}/pdf?notes=1`}>{teaching.pdfWithNotes}</a>
        </li>
      </ul>
      <p role="status">{message}</p>
      {slugs.length === 0 && <p>{teaching.emptyLesson}</p>}
      {isMine ? (
        <>
          <ListEditor
            name={name}
            notes={notes}
            slugs={slugs}
            gestures={gestures}
            run={run}
            change={(changes) => changeLesson({ data: { id, changes } })}
            add={(slug) => addGesture({ data: { id, slug } })}
            remove={(slug) => removeGesture({ data: { id, slug } })}
          />
          <details>
            <summary>{teaching.deleteLesson}</summary>
            <p>{teaching.deleteLessonHelp}</p>
            <button
              type="button"
              onClick={() =>
                run(async () => {
                  await deleteLesson({ data: id });
                  await navigate({ to: "/lessons" });
                })
              }
            >
              {teaching.deleteLessonSure}
            </button>
          </details>
        </>
      ) : (
        <GestureLinks
          gestures={slugs.flatMap(
            (slug) => gestures.find((gesture) => gesture.slug === slug) ?? [],
          )}
        />
      )}
    </main>
  );
}
