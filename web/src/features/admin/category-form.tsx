import type { z } from "zod";
import { locales } from "../../locales";
import { texts, useTexts } from "../../texts";
import type { EditedCategory } from "./categories";
import { type CategoryInput, maxCategoryName } from "./rules";

export type Names = z.input<typeof CategoryInput>;

export function CategoryForm({
  category,
  button,
  clears,
  save,
}: {
  category?: EditedCategory;
  button: string;
  clears?: boolean; // ready for the next one
  save: (names: Names) => Promise<boolean>;
}) {
  const t = useTexts();
  return (
    <form
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const names = Object.fromEntries(new FormData(form));
        const isSaved = await save(names as Names);
        if (isSaved && clears) {
          form.reset();
          form.querySelector("input")?.focus();
        }
      }}
    >
      {locales.map((locale) => (
        <p key={locale}>
          <label>
            {t.name} ({texts[locale].language}){" "}
            <input
              name={locale}
              lang={locale}
              maxLength={maxCategoryName}
              defaultValue={category?.[locale] ?? ""}
              required={locale === "nl"}
            />
          </label>
        </p>
      ))}
      <button type="submit">{button}</button>
    </form>
  );
}
