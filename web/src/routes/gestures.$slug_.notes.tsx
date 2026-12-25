import { env } from "cloudflare:workers";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useRef } from "react";
import { z } from "zod";
import { getGesture } from "../features/gestures/gestures";
import { Refused } from "../features/refused";
import { maxBytes } from "../features/teaching/drawing";
import { openForTeacher } from "../features/teaching/guard";
import {
  getNote,
  removeDrawing,
  saveDrawing,
  saveNote,
} from "../features/teaching/notes";
import {
  DrawingUpload,
  maxCredit,
  maxText,
  NoteTexts,
  noteFields,
  Place,
} from "../features/teaching/rules";
import { teachingTexts, useTeachingTexts } from "../features/teaching/texts";
import { requireTeacher } from "../session";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const loadNote = createServerFn()
  .validator(z.string())
  .handler(async ({ data: slug }) => {
    const { locale } = await openForTeacher(`/gestures/${slug}/notes`);
    const found = await getGesture(env.DB, slug, locale);
    if (!found) throw notFound();
    const { name } = found.gesture;
    const note = await getNote(env.DB, found.gesture.slug);
    return {
      title: `${name}: ${teachingTexts[locale].notes} | SMOG`,
      slug: found.gesture.slug,
      name,
      texts: {
        handshape: note?.handshape,
        place: note?.place,
        orientation: note?.orientation,
        movement: note?.movement,
        note: note?.note,
        drawingCredit: note?.drawingCredit,
      },
      hasDrawing: { "1": !!note?.drawing1, "2": !!note?.drawing2 },
      seen: note?.updatedAt ?? 0,
    };
  });

const Seen = z.object({ slug: z.string(), seen: z.number() });

const changeNote = createServerFn({ method: "POST" })
  .validator(Seen.extend({ texts: NoteTexts }))
  .handler(async ({ data: { slug, seen, texts } }) => {
    await requireTeacher();
    await saveNote(env.DB, slug, seen, texts);
  });

const uploadDrawing = createServerFn({ method: "POST" })
  .validator(DrawingUpload)
  .handler(async ({ data: { slug, place, seen, file } }) => {
    await requireTeacher();
    if (file.size > maxBytes) throw new Refused("bad_drawing");
    await saveDrawing(env, slug, place, seen, await file.arrayBuffer());
  });

const dropDrawing = createServerFn({ method: "POST" })
  .validator(Seen.extend({ place: Place }))
  .handler(async ({ data: { slug, place, seen } }) => {
    await requireTeacher();
    await removeDrawing(env, slug, place, seen);
  });

export const Route = createFileRoute("/gestures/$slug_/notes")({
  loader: ({ params }) => loadNote({ data: params.slug }),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: Notes,
});

function Notes() {
  const { slug, name, texts, hasDrawing, seen } = Route.useLoaderData();
  const t = useTexts();
  const teaching = useTeachingTexts();
  const { run, message } = useAction();
  const isSaving = useRef(false);

  // A second click would look like a change by someone else.
  const save: typeof run = async (change, done) => {
    if (isSaving.current) return false;
    isSaving.current = true;
    const isSaved = await run(change, done);
    isSaving.current = false;
    return isSaved;
  };

  return (
    <main>
      <p>
        <Link to="/gestures/$slug" params={{ slug }}>
          {name}
        </Link>
      </p>
      <h1>
        {name}: {teaching.notes}
      </h1>
      <p>{teaching.notesHelp}</p>
      <p role="status">{message}</p>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const form = Object.fromEntries(new FormData(event.currentTarget));
          save(
            () =>
              changeNote({
                data: { slug, seen, texts: NoteTexts.parse(form) },
              }),
            t.saved,
          );
        }}
      >
        {noteFields.map((field) => (
          <p key={field}>
            <label htmlFor={field}>{teaching.fields[field]}</label>{" "}
            <textarea
              id={field}
              name={field}
              maxLength={maxText}
              defaultValue={texts[field]}
            />
          </p>
        ))}
        <p>
          <label htmlFor="credit">{teaching.credit}</label>{" "}
          <input
            id="credit"
            name="drawingCredit"
            maxLength={maxCredit}
            defaultValue={texts.drawingCredit}
          />
        </p>
        <button type="submit">{t.save}</button>
      </form>
      {Place.options.map((place) => (
        <Drawing
          key={place}
          place={place}
          name={name}
          src={
            hasDrawing[place] &&
            // The number makes the browser load a new drawing.
            `/gestures/${slug}/drawings/${place}?v=${seen}`
          }
          upload={(form) => {
            form.set("slug", slug);
            form.set("place", place);
            form.set("seen", String(seen));
            return save(() => uploadDrawing({ data: form }), t.saved);
          }}
          remove={() =>
            save(
              () => dropDrawing({ data: { slug, place, seen } }),
              t.removed(teaching.drawing(place)),
            )
          }
        />
      ))}
    </main>
  );
}

function Drawing({
  place,
  name,
  src,
  upload,
  remove,
}: {
  place: Place;
  name: string;
  src: string | false;
  upload: (form: FormData) => Promise<unknown>;
  remove: () => Promise<unknown>;
}) {
  const teaching = useTeachingTexts();
  const picker = useRef<HTMLInputElement>(null);
  const id = `drawing-${place}`;
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{teaching.drawing(place)}</h2>
      {src && (
        <p>
          <img src={src} alt={teaching.drawingAlt(place, name)} />{" "}
          <button
            type="button"
            onClick={async () => {
              await remove();
              picker.current?.focus(); // the button goes away
            }}
          >
            {teaching.removeDrawing(place)}
          </button>
        </p>
      )}
      <form
        method="post"
        encType="multipart/form-data"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          await upload(new FormData(form));
          form.reset();
        }}
      >
        <label htmlFor={id}>{teaching.drawingFile}</label>{" "}
        <input
          ref={picker}
          id={id}
          name="file"
          type="file"
          accept="image/png,image/jpeg"
          required
        />{" "}
        <button type="submit">{teaching.upload}</button>
      </form>
    </section>
  );
}
