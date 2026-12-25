import { Link } from "@tanstack/react-router";
import { type ReactNode, useRef } from "react";
import type { z } from "zod";
import { useTexts } from "../../texts";
import type { useAction } from "../../use-action";
import { NameAndNotes } from "./name-and-notes";
import { ListChanges } from "./rules";

/** Changes the gestures, name and notes of a list or a lesson. */
export function ListEditor({
  name,
  notes,
  slugs,
  gestures,
  run,
  change,
  add,
  remove,
  children,
}: {
  name: string;
  notes: string;
  slugs: string[];
  gestures: { slug: string; name: string }[]; // all of them, to pick from
  run: ReturnType<typeof useAction>["run"];
  change: (changes: z.infer<typeof ListChanges>) => Promise<unknown>;
  add: (slug: string) => Promise<unknown>;
  remove: (slug: string) => Promise<unknown>;
  children?: ReactNode;
}) {
  const t = useTexts();
  const items = useRef<HTMLOListElement>(null);
  const isMoving = useRef(false);
  const nameOf = (slug: string) =>
    gestures.find((gesture) => gesture.slug === slug)?.name ?? slug;

  // Swaps two gestures. The button keeps the focus, so you can press it again.
  const move = async (button: HTMLElement, from: number, to: number) => {
    const slug = slugs[from];
    const other = slugs[to];
    if (!slug || !other) return; // already the first or the last
    if (isMoving.current) return; // the page still shows the old order
    isMoving.current = true;
    const order = slugs.with(from, other).with(to, slug);
    await run(() => change({ gestures: order }), t.moved(nameOf(slug), to + 1));
    isMoving.current = false;
    button.focus();
  };

  // The button goes away too, so the focus moves to the list.
  const removeGesture = async (slug: string) => {
    await run(() => remove(slug), t.removed(nameOf(slug)));
    items.current?.focus();
  };

  return (
    <>
      <ol ref={items} tabIndex={-1}>
        {slugs.map((slug, place) => (
          <li key={slug}>
            <Link to="/gestures/$slug" params={{ slug }}>
              {nameOf(slug)}
            </Link>{" "}
            <button
              type="button"
              aria-label={t.moveUp(nameOf(slug))}
              aria-disabled={place === 0}
              onClick={(event) => move(event.currentTarget, place, place - 1)}
            >
              ↑
            </button>{" "}
            <button
              type="button"
              aria-label={t.moveDown(nameOf(slug))}
              aria-disabled={place === slugs.length - 1}
              onClick={(event) => move(event.currentTarget, place, place + 1)}
            >
              ↓
            </button>{" "}
            <button
              type="button"
              aria-label={t.remove(nameOf(slug))}
              onClick={() => removeGesture(slug)}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const slug = String(new FormData(event.currentTarget).get("slug"));
          run(() => add(slug), t.added(name));
        }}
      >
        <label htmlFor="slug">{t.addGesture}</label>{" "}
        <select id="slug" name="slug">
          {gestures
            .filter(({ slug }) => !slugs.includes(slug))
            .map(({ slug, name }) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
        </select>{" "}
        <button type="submit">{t.add}</button>
      </form>

      {children}

      <h2>{t.editList}</h2>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const form = Object.fromEntries(new FormData(event.currentTarget));
          run(() => change(ListChanges.parse(form)), t.saved);
        }}
      >
        <NameAndNotes name={name} notes={notes} />
        <button type="submit">{t.save}</button>
      </form>
    </>
  );
}
