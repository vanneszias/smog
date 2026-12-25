import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { NameAndNotes } from "../features/lists/name-and-notes";
import { NewList } from "../features/lists/rules";
import { openForTeacher } from "../features/teaching/guard";
import { createLesson, getLessons } from "../features/teaching/lessons";
import { teachingTexts, useTeachingTexts } from "../features/teaching/texts";
import { requireTeacher } from "../session";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const loadLessons = createServerFn().handler(async () => {
  const { locale } = await openForTeacher("/lessons");
  const lessons = await getLessons(env.DB);
  return {
    title: `${teachingTexts[locale].lessons} | SMOG`,
    lessons: lessons.map(({ id, name, gestures }) => ({
      id,
      name,
      count: gestures.length,
    })),
  };
});

const makeLesson = createServerFn({ method: "POST" })
  .validator(NewList)
  .handler(async ({ data }) =>
    createLesson(env.DB, (await requireTeacher()).id, data),
  );

export const Route = createFileRoute("/lessons/")({
  loader: () => loadLessons(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: Lessons,
});

function Lessons() {
  const { lessons } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const t = useTexts();
  const teaching = useTeachingTexts();
  const { run, message } = useAction();
  return (
    <main>
      <h1>{teaching.lessons}</h1>
      <p>{teaching.lessonsHelp}</p>
      {lessons.length === 0 && <p>{teaching.noLessons}</p>}
      <ul>
        {lessons.map(({ id, name, count }) => (
          <li key={id}>
            <Link to="/lessons/$id" params={{ id }}>
              {name}
            </Link>{" "}
            ({t.count(count)})
          </li>
        ))}
      </ul>
      <h2>{teaching.newLesson}</h2>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const form = Object.fromEntries(new FormData(event.currentTarget));
          run(async () => {
            const id = await makeLesson({ data: NewList.parse(form) });
            await navigate({ to: "/lessons/$id", params: { id } });
          });
        }}
      >
        <NameAndNotes />
        <button type="submit">{teaching.createLesson}</button>
      </form>
      <p role="alert">{message}</p>
    </main>
  );
}
