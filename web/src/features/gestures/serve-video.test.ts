import { env } from "cloudflare:workers";
import { beforeAll, expect, test } from "vitest";
import { serveVideo } from "./serve-video";

let etag: string;
beforeAll(async () => {
  await env.FILES.put("videos/a-b_c.mp4", "0123456789");
  etag = (await env.FILES.head("videos/a-b_c.mp4"))?.httpEtag ?? "";
});

const get = (headers = {}, method = "GET", name = "a-b_c.mp4") =>
  serveVideo(
    env.FILES,
    new Request("https://smog.example/videos/x", { method, headers }),
    name,
  );

const textIn = async (response: Response) =>
  new TextDecoder().decode(await response.arrayBuffer());

test("gives the whole video, and only its headers for HEAD", async () => {
  for (const method of ["GET", "HEAD"]) {
    const response = await get({}, method);
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toEqual({
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=31536000, immutable",
      "content-length": "10",
      "content-type": "video/mp4",
      etag,
      "x-content-type-options": "nosniff",
    });
    expect(await textIn(response)).toBe(method === "GET" ? "0123456789" : "");
  }
});

test.each([
  ["bytes=0-1", "01", "0-1"],
  ["bytes=9-9", "9", "9-9"],
  ["bytes=4-", "456789", "4-9"],
  ["bytes=4-999", "456789", "4-9"],
  ["bytes=0-", "0123456789", "0-9"],
  ["bytes=-3", "789", "7-9"],
  ["bytes=-999", "0123456789", "0-9"],
])("%s gives a part", async (range, body, place) => {
  const response = await get({ Range: range });
  expect(response.status).toBe(206);
  expect(response.headers.get("Content-Range")).toBe(`bytes ${place}/10`);
  expect(response.headers.get("Content-Length")).toBe(String(body.length));
  expect(await textIn(response)).toBe(body);
});

test.each(["bytes=10-", "bytes=10-20", "bytes=-0"])(
  "%s is outside the video",
  async (range) => {
    const response = await get({ Range: range });
    expect(response.status).toBe(416);
    expect(response.headers.get("Content-Range")).toBe("bytes */10");
    expect(response.headers.has("Cache-Control")).toBe(false);
  },
);

test.each(["bytes=5-2", "bytes=-", "bytes=a-b", "items=0-1", "bytes=0-1,3-4"])(
  "%s gives the whole video",
  async (range) => {
    const response = await get({ Range: range });
    expect(response.status).toBe(200);
    expect(await textIn(response)).toBe("0123456789");
  },
);

test("sends nothing again when the player has it", async () => {
  for (const value of [etag, `W/${etag}`, `"other", ${etag}`, "*"]) {
    const response = await get({ "If-None-Match": value, Range: "bytes=0-1" });
    expect(response.status).toBe(304);
    expect(response.headers.get("ETag")).toBe(etag);
  }
  expect((await get({ "If-None-Match": '"other"' })).status).toBe(200);
});

test("gives a part only of the video the player started with", async () => {
  const statusFor = async (ifRange: string) =>
    (await get({ Range: "bytes=0-1", "If-Range": ifRange })).status;
  expect(await statusFor(etag)).toBe(206);
  expect(await statusFor('"other"')).toBe(200);
  expect(await statusFor(`W/${etag}`)).toBe(200);
});

test("never opens another folder", async () => {
  for (const key of ["drawings/a.mp4", "logos/a.mp4", "uploads/a.mp4", "a.mp4"])
    await env.FILES.put(key, "private");
  await env.FILES.put("videos/notes.txt", "private");
  for (const name of [
    "../drawings/a.mp4",
    "/logos/a.mp4",
    "..%2Fuploads%2Fa.mp4",
    "../uploads/a.mp4",
    "a.mp4",
    "notes.txt",
    "",
  ]) {
    const response = await get({}, "GET", name);
    expect(response.status).toBe(404);
    expect(await textIn(response)).toBe("");
  }
});
