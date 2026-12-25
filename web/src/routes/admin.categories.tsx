import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useRef } from "react";
import { z } from "zod";
import {
  createCategory,
  deleteCategory,
  listCategories,
  moveCategory,
  renameCategory,
} from "../features/admin/categories";
import { CategoryForm } from "../features/admin/category-form";
import { openAdminPage } from "../features/admin/page";
import { CategoryInput } from "../features/admin/rules";
import { useAdminTexts } from "../features/admin/texts";
import { requireAdmin } from "../session";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const loadCategories = createServerFn().handler(async () => {
  const { categories } = await openAdminPage("/admin/categories");
  return { title: categories, categories: await listCategories(env.DB) };
});

const addCategory = createServerFn({ method: "POST" })
  .validator(CategoryInput)
  .handler(async ({ data }) => {
    await createCategory(env.DB, (await requireAdmin()).id, data);
  });

const saveCategory = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), names: CategoryInput }))
  .handler(async ({ data: { id, names } }) => {
    await renameCategory(env.DB, (await requireAdmin()).id, id, names);
  });

const placeCategory = createServerFn({ method: "POST" })
  .validator(
    z.object({ id: z.string(), step: z.union([z.literal(-1), z.literal(1)]) }),
  )
  .handler(async ({ data: { id, step } }) => {
    await moveCategory(env.DB, (await requireAdmin()).id, id, step);
  });

const removeCategory = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await deleteCategory(env.DB, (await requireAdmin()).id, id);
  });

export const Route = createFileRoute("/admin/categories")({
  loader: () => loadCategories(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: Categories,
});

function Categories() {
  const { categories } = Route.useLoaderData();
  const t = useTexts();
  const a = useAdminTexts();
  const { run, message } = useAction();
  const items = useRef<HTMLOListElement>(null);
  const isMoving = useRef(false);

  // The button keeps the focus, so you can press it again.
  const move = async (button: HTMLElement, from: number, step: -1 | 1) => {
    const category = categories[from];
    if (!category || !categories[from + step]) return; // already the first or the last
    if (isMoving.current) return; // the page still shows the old order
    isMoving.current = true;
    await run(
      () => placeCategory({ data: { id: category.id, step } }),
      t.moved(category.nl, from + step + 1),
    );
    isMoving.current = false;
    button.focus();
  };

  // The button goes away too, so the focus moves to the list.
  const remove = async (id: string, name: string) => {
    await run(() => removeCategory({ data: id }), t.removed(name));
    items.current?.focus();
  };

  return (
    <main>
      <p>
        <Link to="/admin">{a.admin}</Link>
      </p>
      <h1>{a.categories}</h1>
      <p role="status">{message}</p>
      <ol ref={items} tabIndex={-1}>
        {categories.map((category, place) => {
          const { id, nl } = category;
          return (
            <li key={id}>
              <fieldset>
                <legend>{nl}</legend>
                <CategoryForm
                  category={category}
                  button={t.save}
                  save={(names) =>
                    run(() => saveCategory({ data: { id, names } }), t.saved)
                  }
                />
                <button
                  type="button"
                  aria-label={t.moveUp(nl)}
                  aria-disabled={place === 0}
                  onClick={(event) => move(event.currentTarget, place, -1)}
                >
                  ↑
                </button>{" "}
                <button
                  type="button"
                  aria-label={t.moveDown(nl)}
                  aria-disabled={place === categories.length - 1}
                  onClick={(event) => move(event.currentTarget, place, 1)}
                >
                  ↓
                </button>
                <details>
                  <summary>{t.remove(nl)}</summary>
                  <p>{a.deleteCategoryHelp}</p>
                  <button type="button" onClick={() => remove(id, nl)}>
                    {a.sure}
                  </button>
                </details>
              </fieldset>
            </li>
          );
        })}
      </ol>
      <h2>{a.newCategory}</h2>
      <CategoryForm
        key={categories.length}
        button={t.add}
        save={(names) => run(() => addCategory({ data: names }), t.saved)}
      />
    </main>
  );
}
