import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  createCategory,
  deleteCategory,
  listCategories,
  moveCategory,
  renameCategory,
} from "./categories";
import { listAllGestures } from "./gestures";
import { getLog } from "./log";
import { actionsOn, makeUser, refuses } from "./test-admin";

const names = async () => (await listCategories(env.DB)).map(({ nl }) => nl);

test("adds, renames, moves and deletes, and logs only real changes", async () => {
  const admin = await makeUser("admin", "Ann");
  const add = () =>
    createCategory(env.DB, admin, { nl: "Dieren", en: "", fr: "" });
  await Promise.all([add(), add()]);
  const { results } = await env.DB.prepare(
    "SELECT slug FROM category WHERE name_nl = 'Dieren' ORDER BY slug",
  ).all();
  expect(results).toEqual([{ slug: "dieren-2" }, { slug: "dieren-3" }]);

  const start = ["acties", "dieren", "personen", "voeding & keuken"];
  expect(await names()).toEqual([...start, "Dieren", "Dieren"]);
  const [first, second] = await listCategories(env.DB);
  const id = String(second?.id);

  await moveCategory(env.DB, admin, id, -1);
  expect((await names()).slice(0, 3)).toEqual(["dieren", "acties", "personen"]);
  await moveCategory(env.DB, admin, id, -1); // already the first
  expect(await actionsOn(id)).toEqual(["category.move"]);
  await moveCategory(env.DB, admin, String(first?.id), 1);
  expect((await names()).slice(0, 3)).toEqual(["dieren", "personen", "acties"]);

  await renameCategory(env.DB, admin, id, { nl: "beesten", en: "", fr: "b" });
  expect((await listCategories(env.DB))[0]).toEqual({
    id,
    nl: "beesten",
    en: null,
    fr: "b",
  });
  expect((await getLog(env.DB))[0]).toMatchObject({
    who: "Ann",
    action: "category.update",
    target: "beesten",
  });

  const gestures = await listAllGestures(env.DB);
  await deleteCategory(env.DB, admin, id);
  expect(await listAllGestures(env.DB)).toEqual(gestures);
  await refuses(deleteCategory(env.DB, admin, id), "not_found");
  await refuses(
    renameCategory(env.DB, admin, id, { nl: "x", en: "", fr: "" }),
    "not_found",
  );
  expect(await actionsOn(id)).toEqual([
    "category.move",
    "category.update",
    "category.delete",
  ]);
});
