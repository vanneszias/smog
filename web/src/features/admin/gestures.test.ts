import { env } from "cloudflare:workers";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import {
  createGesture,
  deleteGesture,
  getEditedGesture,
  listAllGestures,
  updateGesture,
} from "./gestures";
import { GestureInput } from "./rules";
import { slugify } from "./slugs";
import { actionsOn, makeUser, refuses } from "./test-admin";

const aap = "7afb2ea3-612f-893d-be5c-0ae86188d4b9"; // has a video and three languages
const dieren = "875ad631-1d07-84ba-b6a0-f29f7db227a1";

const newVideo = `videos/smog-${crypto.randomUUID()}.mp4`;
const goneVideo = `videos/smog-${crypto.randomUUID()}.mp4`;

let admin: string;
beforeAll(async () => {
  admin = await makeUser("admin");
  await env.FILES.put(newVideo, "x");
});
afterEach(() => vi.restoreAllMocks());

const text = (name: string, keywords = "") => ({
  name,
  description: "",
  keywords,
});
const input = (nl: string, more: Partial<typeof GestureInput._input> = {}) =>
  GestureInput.parse({
    texts: { nl: text(nl), en: text(""), fr: text("") },
    categories: [],
    published: false,
    ...more,
  });
const slugOf = (id: string) =>
  env.DB.prepare("SELECT slug FROM gesture WHERE id = ?1")
    .bind(id)
    .first("slug");

test("makes a slug without accents, and numbers doubles", async () => {
  const names = ["Één Café!", "een café", "Eén  cafe"];
  const ids = await Promise.all(
    names.map((name) => createGesture(env.DB, admin, input(name))),
  );
  const slugs = await Promise.all(ids.map(slugOf));
  expect(slugs.sort()).toEqual(["een-cafe", "een-cafe-2", "een-cafe-3"]);

  const long = "a".repeat(100);
  await createGesture(env.DB, admin, input(long));
  const second = await createGesture(env.DB, admin, input(long));
  expect(await slugOf(second)).toBe(`${"a".repeat(78)}-2`);
  expect(slugify("?!")).toBe("");
  expect(await slugOf(await createGesture(env.DB, admin, input("?!")))).toBe(
    "gesture",
  );
});

test("adds a complete gesture in one go", async () => {
  const id = await createGesture(
    env.DB,
    admin,
    input("Zoë", {
      texts: { nl: text("Zoë", "a,, b,a\nc"), en: text("Zoe"), fr: text("") },
      categories: [dieren, "unknown"],
      published: true,
      video: newVideo,
    }),
  );
  expect(await getEditedGesture(env.DB, id)).toMatchObject({
    published: 1,
    videoUrl: `/${newVideo}`,
    texts: { nl: text("Zoë", "a, b, c"), en: text("Zoe") },
    categories: [dieren],
  });
  expect((await listAllGestures(env.DB)).at(-1)?.name).toBe("Zoë");
  expect(await actionsOn(id)).toEqual(["gesture.create"]);
});

test("a stale save changes nothing, also when two save at once", async () => {
  vi.spyOn(Date, "now").mockReturnValue(1); // the same moment for all
  const id = await createGesture(env.DB, admin, input("Oud"));
  const { updatedAt } = await getEditedGesture(env.DB, id);
  const saves = await Promise.allSettled(
    ["Een", "Twee"].map((name) =>
      updateGesture(env.DB, admin, id, updatedAt, input(name)),
    ),
  );
  expect(saves.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);

  const before = await getEditedGesture(env.DB, id);
  expect(before.texts.nl?.name).toBe("Een");
  await refuses(
    updateGesture(
      env.DB,
      admin,
      id,
      updatedAt,
      input("Drie", { categories: [dieren], video: newVideo }),
    ),
    "changed",
  );
  expect(await getEditedGesture(env.DB, id)).toEqual(before);
  expect(await actionsOn(id)).toEqual(["gesture.create", "gesture.update"]);
  expect(await slugOf(id)).toBe("oud");
});

test("does not publish without a video", async () => {
  const published = input("Leeg", { published: true });
  await refuses(createGesture(env.DB, admin, published), "no_video");
  const id = await createGesture(env.DB, admin, input("Leeg"));
  const before = await getEditedGesture(env.DB, id);
  await refuses(
    updateGesture(env.DB, admin, id, before.updatedAt, published),
    "no_video",
  );
  expect(await getEditedGesture(env.DB, id)).toEqual(before);
  await refuses(
    updateGesture(env.DB, admin, id, before.updatedAt, {
      ...published,
      video: goneVideo,
    }),
    "no_video",
  );
  await updateGesture(env.DB, admin, id, before.updatedAt, {
    ...published,
    video: newVideo,
  });
  expect((await getEditedGesture(env.DB, id)).videoUrl).toBe(`/${newVideo}`);
});

test("an emptied translation goes away, the video stays", async () => {
  const before = await getEditedGesture(env.DB, aap);
  const texts = { nl: text("Aap"), en: text(" "), fr: text("Singe") };
  await updateGesture(
    env.DB,
    admin,
    aap,
    before.updatedAt,
    input("Aap", { texts, published: true }),
  );
  const after = await getEditedGesture(env.DB, aap);
  expect(Object.keys(after.texts).sort()).toEqual(["fr", "nl"]);
  expect(after.videoUrl).toBe(before.videoUrl);
  expect(after.categories).toEqual([]);
});

test("deletes a gesture and its drawings", async () => {
  const id = await createGesture(env.DB, admin, input("Weg"));
  await env.FILES.put("drawing", "x");
  await env.DB.prepare(
    "INSERT INTO teacher_note (gesture_id, drawing_2, updated_at) VALUES (?1, 'drawing', 0)",
  )
    .bind(id)
    .run();
  await deleteGesture(env.DB, admin, id);
  expect(await env.FILES.head("drawing")).toBeNull();
  await refuses(deleteGesture(env.DB, admin, id), "not_found");
  await refuses(updateGesture(env.DB, admin, id, 0, input("Weg")), "not_found");
  expect(await actionsOn(id)).toEqual(["gesture.create", "gesture.delete"]);
});

test("checks the limits", () => {
  const ok = (nl: ReturnType<typeof text>, categories: string[] = []) =>
    GestureInput.safeParse({
      texts: { nl, en: text(""), fr: text("") },
      categories,
      published: false,
    }).success;
  const words = (count: number) =>
    Array.from({ length: count }, (_, i) => `w${i}`);
  expect(ok(text("a".repeat(120), words(30).join()), words(20))).toBe(true);
  expect(ok(text(" "))).toBe(false);
  expect(ok(text("a".repeat(121)))).toBe(false);
  expect(ok(text("a\0b"))).toBe(false);
  expect(ok(text("a", "b\0"))).toBe(false);
  expect(ok(text("a", words(31).join()))).toBe(false);
  expect(ok(text("a", "b".repeat(61)))).toBe(false);
  expect(ok({ ...text("a"), description: "b".repeat(2001) })).toBe(false);
  expect(ok(text("a"), words(21))).toBe(false);
  // Only a video that an admin added.
  for (const video of ["drawings/a", "videos/a.mp4", `${newVideo}/../a`]) {
    expect(() => input("a", { video })).toThrow();
  }
});

test("refuses a translation without a name, and loses nothing", async () => {
  const id = await createGesture(env.DB, admin, input("Naamloos"));
  const { updatedAt } = await getEditedGesture(env.DB, id);
  const nameless = input("Naamloos 2", {
    texts: {
      nl: text("Naamloos 2"),
      en: { ...text(""), description: "Some text" },
      fr: text(""),
    },
  });
  await expect(
    updateGesture(env.DB, admin, id, updatedAt, nameless),
  ).rejects.toThrow("no_name");
  const { texts } = await getEditedGesture(env.DB, id);
  expect(texts.nl?.name).toBe("Naamloos");
});
