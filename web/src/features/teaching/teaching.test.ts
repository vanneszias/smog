import { env } from "cloudflare:workers";
import { beforeEach, expect, test, vi } from "vitest";
import { call, signIn } from "../../api/test-client";
import type { User } from "../account/account";
import {
  addToList,
  deleteList,
  getSharedList,
  removeFromList,
  updateList,
} from "../lists/lists";
import { drawingType, maxBytes } from "./drawing";
import { canChange, createLesson, getLesson, getLessons } from "./lessons";
import {
  getDrawing,
  getNote,
  removeDrawing,
  saveDrawing,
  saveNote,
} from "./notes";
import { lessonHtml, pdfName } from "./pdf";

const { DB, FILES } = env;

const note = {
  handshape: "C-hand",
  place: "bij de mond",
  orientation: "",
  movement: "<b>boog</b>",
  note: "op lettergrepen",
  drawingCredit: "Jan & Mia",
};

const png = (width = 2, height = 2, size = 45) => {
  const view = new DataView(new ArrayBuffer(size));
  view.setBigUint64(0, 0x89504e470d0a1a0an);
  view.setUint32(8, 13);
  view.setUint32(12, 0x49484452);
  view.setUint32(16, width);
  view.setUint32(20, height);
  view.setUint32(size - 8, 0x49454e44);
  return view.buffer;
};

// One part with text, then the size, then the end.
const jpeg = (width = 2, height = 2) => {
  const { buffer } = new Uint8Array([
    ...[0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2],
    ...[0xff, 0xc2, 0, 11, 8, height >> 8, height & 255],
    ...[width >> 8, width & 255, 1, 1, 0x11, 0],
    ...[0xff, 0xda, 0, 2, 0xff, 0xd9],
  ]);
  return buffer;
};

let person = 0;
async function makeUser(role: User["role"]) {
  const email = `${role}${++person}@example.com`;
  const token = await signIn(email);
  await DB.prepare("UPDATE user SET role = ? WHERE email = ?")
    .bind(role, email)
    .run();
  const user = await DB.prepare("SELECT * FROM user WHERE email = ?")
    .bind(email)
    .first<User>();
  return { ...(user as User), token };
}
const answer = async (path: string, token?: string) => {
  const response = await call("GET", path, { token });
  return [response.status, await response.json()] as const;
};
const keys = async () =>
  (await FILES.list()).objects.map(({ key }) => key).sort();

beforeEach(async () => {
  await DB.exec("DELETE FROM list");
  await DB.exec("DELETE FROM teacher_note");
  await FILES.delete(await keys());
});

test("only teachers and admins get lessons", async () => {
  const teacher = await makeUser("teacher");
  await createLesson(DB, teacher.id, { name: "Les 1" });
  const { token } = await makeUser("user");
  expect(await answer("/api/lessons")).toMatchObject([
    401,
    { code: "signed_out" },
  ]);
  expect(await answer("/api/lessons", token)).toEqual([
    403,
    { code: "not_allowed", message: expect.any(String) },
  ]);
  for (const role of ["teacher", "admin"] as const) {
    const reader = await makeUser(role);
    expect(await answer("/api/lessons", reader.token)).toMatchObject([
      200,
      { lessons: [{ name: "Les 1" }] },
    ]);
  }
});

test("only the owner or an admin changes a lesson", async () => {
  const owner = await makeUser("teacher");
  const id = await createLesson(DB, owner.id, { name: "Les 1" });
  await addToList(DB, canChange(owner), id, "aap");
  await addToList(DB, canChange(owner), id, "eten");
  const before = await getLesson(DB, id);

  const other = canChange(await makeUser("teacher"));
  for (const change of [
    () => updateList(DB, other, id, { name: "Van mij" }),
    () => updateList(DB, other, id, { gestures: ["eten", "aap"] }),
    () => addToList(DB, other, id, "mama"),
    () => removeFromList(DB, other, id, "aap"),
    () => deleteList(DB, other, id),
  ]) {
    await expect(change()).rejects.toThrow("not_found");
  }
  expect(await getLesson(DB, id)).toEqual(before);

  const admin = canChange(await makeUser("admin"));
  const gestures = ["eten", "aap"];
  expect(
    await updateList(DB, admin, id, { name: "Les 2", gestures }),
  ).toMatchObject({ name: "Les 2", gestures, ownerId: owner.id });
  await deleteList(DB, admin, id);
  expect(await getLessons(DB)).toEqual([]);
});

test("a teacher or admin cannot use the lists of someone else as lessons", async () => {
  const owner = await makeUser("teacher");
  await call("POST", "/api/favorites", {
    token: owner.token,
    body: { gestures: ["aap"] },
  });
  await call("POST", "/api/lists", { token: owner.token, body: { name: "x" } });
  const { results } = await DB.prepare("SELECT id FROM list").all<{
    id: string;
  }>();
  expect(results).toHaveLength(2);
  for (const user of [owner, await makeUser("admin")]) {
    for (const { id } of results) {
      await expect(getLesson(DB, id)).rejects.toThrow("not_found");
      await expect(deleteList(DB, canChange(user), id)).rejects.toThrow(
        "not_found",
      );
    }
  }
});

test("a lesson is not one of your lists, and has no link", async () => {
  const { id: owner, token } = await makeUser("teacher");
  await DB.prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100)
     INSERT INTO list (id, owner_id, name, for_teachers, updated_at)
     SELECT 'les-' || i, ?, 'Les', 1, 1 FROM n`,
  )
    .bind(owner)
    .run();
  const made = await call("POST", "/api/lists", { token, body: { name: "x" } });
  expect(made.status).toBe(201);
  const [, { lists }] = (await answer("/api/lists", token)) as [
    number,
    { lists: unknown[] },
  ];
  expect(lists).toHaveLength(1);
  const shared = await call("POST", "/api/lists/les-1/share", { token });
  expect(shared.status).toBe(404);
  await DB.exec("UPDATE list SET share_token = 'old' WHERE id = 'les-1'");
  await expect(getSharedList(DB, "old")).rejects.toThrow("not_found");
});

test("a note that someone else changed is not overwritten", async () => {
  expect(await getNote(DB, "aap")).toBeNull();
  await saveNote(DB, "aap", 0, note);
  const first = await getNote(DB, "aap");
  expect(first).toMatchObject(note);
  await expect(saveNote(DB, "aap", 0, note)).rejects.toThrow("changed");

  const seen = first?.updatedAt ?? 0;
  await saveNote(DB, "aap", seen, { ...note, place: "naast de mond" });
  await expect(saveNote(DB, "aap", seen, note)).rejects.toThrow("changed");
  expect(await getNote(DB, "aap")).toMatchObject({ place: "naast de mond" });
  await expect(saveNote(DB, "nope", 0, note)).rejects.toThrow("not_found");
});

test("a new drawing replaces the old file, and a stale one leaves nothing", async () => {
  const seen = async () => (await getNote(DB, "aap"))?.updatedAt ?? 0;
  await saveDrawing(env, "aap", "1", 0, png());
  const [old] = await keys();
  await expect(saveDrawing(env, "aap", "1", 0, jpeg())).rejects.toThrow(
    "changed",
  );
  expect(await keys()).toEqual([old]);

  await saveDrawing(env, "aap", "1", await seen(), jpeg());
  expect(await keys()).toHaveLength(1);
  expect(await keys()).not.toContain(old);
  const file = await getDrawing(env, "aap", "1");
  expect(file.httpMetadata?.contentType).toBe("image/jpeg");
  expect(await file.arrayBuffer()).toEqual(jpeg());
  await expect(getDrawing(env, "aap", "2")).rejects.toThrow("not_found");

  await removeDrawing(env, "aap", "1", await seen());
  expect(await keys()).toEqual([]);
  await expect(getDrawing(env, "aap", "1")).rejects.toThrow("not_found");
});

test("takes a PNG or JPEG up to 1200 pixels and 512 KB", () => {
  expect(drawingType(png(1200, 1200))).toBe("image/png");
  expect(drawingType(jpeg(1200, 1200))).toBe("image/jpeg");
  expect(drawingType(png(2, 2, maxBytes))).toBe("image/png");
});

const text = (value: string) => new TextEncoder().encode(value).buffer;
test.each([
  ["nothing", new ArrayBuffer(0)],
  ["a GIF", text(`GIF89a${"\0".repeat(60)}`)],
  ["an SVG", text(`<svg xmlns="http://www.w3.org/2000/svg">${" ".repeat(60)}`)],
  ["a PNG that is too big", png(2, 2, maxBytes + 1)],
  ["a PNG that is too wide", png(1201, 2)],
  ["a PNG that is too high", png(2, 1201)],
  ["a PNG without size", png(0, 2)],
  ["a JPEG that is too wide", jpeg(1201, 2)],
  ["a JPEG that is too high", jpeg(2, 1201)],
  ["half a PNG", png(2, 2, 100).slice(0, 60)],
  ["half a JPEG", jpeg().slice(0, -2)],
  ["the start of a JPEG", jpeg().slice(0, 4)],
])("refuses %s", (_, bytes) => {
  expect(drawingType(bytes)).toBeUndefined();
});

test("the PDF escapes text, and holds notes only when you ask", async () => {
  const owner = await makeUser("teacher");
  const id = await createLesson(DB, owner.id, {
    name: "<script>1</script>",
    notes: "Jip & Janneke",
  });
  await addToList(DB, canChange(owner), id, "aap");
  const lesson = await getLesson(DB, id);
  await saveNote(DB, "aap", 0, note);
  const { updatedAt = 0 } = (await getNote(DB, "aap")) ?? {};
  await saveDrawing(env, "aap", "2", updatedAt, png());

  const plain = await lessonHtml(env, lesson, "en", false);
  expect(plain).toContain('<html lang="en">');
  expect(plain).toContain("<h1>&lt;script&gt;1&lt;/script&gt;</h1>");
  expect(plain).toContain("Jip &amp; Janneke");
  expect(plain).toContain("Monkey");
  expect(plain).toContain("Keywords: gorilla, ape");
  expect(plain).toContain('src="data:image/png;base64,iVBORw0KGgo');
  expect(plain).toContain("© Jan &amp; Mia");
  for (const secret of ["C-hand", "bij de mond", "boog", "lettergrepen"]) {
    expect(plain).not.toContain(secret);
  }

  const full = await lessonHtml(env, lesson, "nl", true);
  expect(full).toContain("<dt>HC</dt><dd>C-hand</dd>");
  expect(full).toContain("&lt;b&gt;boog&lt;/b&gt;");
  expect(full).toContain("op lettergrepen");
  expect(full).not.toContain("<dt>OR</dt>");

  const gestures = Array.from({ length: 151 }, () => "aap");
  await expect(
    lessonHtml(env, { ...lesson, gestures }, "nl", false),
  ).rejects.toThrow("pdf_too_big");
});

test.each([
  ["Les 1: café", "Les-1-cafe.pdf"],
  ['"\r\n/../', "lesson.pdf"],
])("the file of %j is %s", (name, file) => {
  expect(pdfName(name)).toBe(file);
});

test("public answers hold nothing of teachers", async () => {
  await saveNote(DB, "aap", 0, note);
  const { updatedAt = 0 } = (await getNote(DB, "aap")) ?? {};
  await saveDrawing(env, "aap", "1", updatedAt, png());
  for (const path of [
    "/api/gestures",
    "/api/gestures/aap",
    "/api/search?q=aap",
  ]) {
    const [status, json] = await answer(path);
    expect(status).toBe(200);
    expect(JSON.stringify(json)).not.toMatch(
      /C-hand|bij de mond|boog|lettergrepen|Mia|drawing|handshape/,
    );
  }
});

test("a file that cannot be deleted does not make the save fail", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await saveDrawing(env, "eten", "1", 0, png());
  const seen = (await getNote(DB, "eten"))?.updatedAt ?? 0;
  const [old] = await keys();
  const broken = vi.spyOn(FILES, "delete").mockRejectedValue(new Error("down"));
  await saveDrawing(env, "eten", "1", seen, jpeg());
  broken.mockRestore();
  log.mockRestore();
  expect((await getNote(DB, "eten"))?.drawing1).not.toBe(old);
});
