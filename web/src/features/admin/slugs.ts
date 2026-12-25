const maxSlug = 80;

/** Lowercase, without accents. Also how we sort names. */
export const normalizeText = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const cut = (slug: string, max: number) =>
  slug.slice(0, max).replace(/^-+|-+$/g, "");

export const slugify = (name: string) =>
  cut(
    normalizeText(name)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-/, ""),
    maxSlug,
  );

/**
 * Tries a slug, then the same with -2, -3 and so on. The database refuses a double,
 * so two admins can add the same name at once.
 */
export async function withFreeSlug(
  table: "gesture" | "category",
  name: string,
  insert: (slug: string) => Promise<unknown>,
) {
  const base = slugify(name) || table; // a name can be only signs
  for (let number = 1; ; number++) {
    const end = number === 1 ? "" : `-${number}`;
    try {
      await insert(cut(base, maxSlug - end.length) + end);
      return;
    } catch (error) {
      if (!String(error).includes(`UNIQUE constraint failed: ${table}.slug`)) {
        throw error;
      }
    }
  }
}
