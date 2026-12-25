import { env } from "cloudflare:workers";
import { beforeEach, expect, test } from "vitest";
import { getLog } from "./log";
import { actionsOn, makeUser, refuses } from "./test-admin";
import { changeRole, deleteUser, findUsers } from "./users";

let admin: string;
beforeEach(async () => {
  await env.DB.exec("DELETE FROM user");
  admin = await makeUser("admin", "Ann");
});

const countAdmins = () =>
  env.DB.prepare("SELECT count(*) AS n FROM user WHERE role = 'admin'").first(
    "n",
  );

test("searches email and name, and takes % and _ as they are", async () => {
  const id = await makeUser("user", "Bo 100%_\\");
  const find = async (search: string) =>
    (await findUsers(env.DB, search)).map((user) => user.id);
  expect(await find("bo ")).toEqual([id]);
  expect(await find(`${id.toUpperCase()}@example`)).toEqual([id]);
  for (const sign of ["%", "_", "\\"]) expect(await find(sign)).toEqual([id]);
  expect(await find("%Bo%")).toEqual([]);
  expect(await find("' OR 1=1 --")).toEqual([]);
  expect(await find("x".repeat(254))).toEqual([]);
  expect(await find("")).toHaveLength(2);
});

test("shows at most 50", async () => {
  await Promise.all(Array.from({ length: 55 }, () => makeUser("user")));
  expect(await findUsers(env.DB, "example.com")).toHaveLength(50);
});

test("changes a role, and logs it once", async () => {
  const id = await makeUser("user");
  await changeRole(env.DB, admin, id, "teacher");
  await changeRole(env.DB, admin, id, "teacher");
  expect(await actionsOn(id)).toEqual(["user.role"]);
  await refuses(changeRole(env.DB, admin, "unknown", "user"), "not_found");
  expect(await actionsOn("unknown")).toEqual([]);
});

test("the last admin stays", async () => {
  await refuses(changeRole(env.DB, admin, admin, "user"), "last_admin");
  await refuses(deleteUser(env.DB, admin, admin), "last_admin");
  expect(await actionsOn(admin)).toEqual([]);
});

test("two admins cannot both go at once", async () => {
  const pairs = [
    [changeRole, changeRole],
    [deleteUser, deleteUser],
    [changeRole, deleteUser],
  ];
  for (const pair of pairs) {
    await env.DB.exec("DELETE FROM user");
    const two = [await makeUser("admin"), await makeUser("admin")];
    const done = await Promise.allSettled(
      pair.map((change, i) =>
        change(env.DB, String(two[1 - i]), String(two[i]), "user"),
      ),
    );
    expect(done.filter((d) => d.status === "fulfilled")).toHaveLength(1);
    expect(await countAdmins()).toBe(1);
  }
});

test("deleting someone is in the log, without their email address", async () => {
  const id = await makeUser("teacher");
  await deleteUser(env.DB, admin, id);
  await refuses(deleteUser(env.DB, admin, id), "not_found");
  expect(await actionsOn(id)).toEqual(["user.delete"]);
  expect((await getLog(env.DB))[0]).toMatchObject({ who: "Ann", target: id });
});

test("an admin who deletes themselves stays in the log without a name", async () => {
  await makeUser("admin");
  await deleteUser(env.DB, admin, admin);
  expect((await getLog(env.DB))[0]).toMatchObject({ who: null, target: admin });
});
