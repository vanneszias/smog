import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import { requireAdmin } from "../../session";
import { Refused } from "../refused";
import { maxVideoBytes } from "./rules";
import { makeMp4 } from "./test-mp4";
import { answerUpload } from "./video";

vi.mock("../../session", () => ({ requireAdmin: vi.fn() }));
vi.spyOn(console, "error").mockImplementation(() => {});
afterEach(async () => {
  const { objects } = await env.FILES.list();
  await env.FILES.delete(objects.map(({ key }) => key));
});

const keys = async () => (await env.FILES.list()).objects.map(({ key }) => key);

/** Stands in for Cloudflare: reads the upload, and gives this back. */
function converter(result: () => Uint8Array<ArrayBuffer>) {
  const asked: unknown[] = [];
  const MEDIA = {
    input: (input: ReadableStream) => ({
      transform: (size: unknown) => ({
        output: (output: unknown) => ({
          media: async () => {
            asked.push(size, output);
            await new Response(input).arrayBuffer();
            return new Response(result()).body;
          },
        }),
      }),
    }),
  } as unknown as MediaBinding;
  return { MEDIA, asked };
}

async function send(
  body: Uint8Array<ArrayBuffer>,
  MEDIA?: MediaBinding,
  size = body.length,
) {
  const request = new Request("https://smog.example/admin/videos", {
    method: "PUT",
    body,
    headers: { "Content-Length": String(size) },
  });
  const response = await answerUpload({ FILES: env.FILES, MEDIA }, request);
  const answer: { video?: string; code?: string } = await response.json();
  return { status: response.status, ...answer };
}

test("converts a video, keeps the result and removes the upload", async () => {
  const converted = makeMp4({ seconds: 9 });
  const { MEDIA, asked } = converter(() => converted);
  const { status, video = "" } = await send(makeMp4({ codec: "hvc1" }), MEDIA);
  expect(status).toBe(200);
  expect(video).toMatch(/^videos\/smog-[\da-f-]{36}\.mp4$/);
  expect(asked).toEqual([
    { height: 1080, fit: "scale-down" },
    { mode: "video" },
  ]);
  expect(await keys()).toEqual([video]);
  const kept = await (await env.FILES.get(video))?.bytes();
  expect(kept).toEqual(converted);
});

test("on your own computer an H.264 video stays as it is", async () => {
  expect(await send(makeMp4())).toMatchObject({ status: 200 });
  expect(await send(makeMp4({ codec: "hvc1" }))).toEqual({
    status: 400,
    code: "video_failed",
  });
  expect(await keys()).toHaveLength(1);
});

test("only for an admin", async () => {
  for (const code of ["signed_out", "not_allowed"] as const) {
    vi.mocked(requireAdmin).mockRejectedValueOnce(new Refused(code));
    expect(await send(makeMp4())).toEqual({ status: 403, code });
  }
  expect(await keys()).toEqual([]);
});

test("refuses what is too big, too long or no video", async () => {
  const refused = { status: 400, code: "bad_video" };
  const { MEDIA, asked } = converter(makeMp4);
  expect(await send(makeMp4(), MEDIA, maxVideoBytes)).toEqual(refused);
  for (const file of [
    makeMp4({ seconds: 61 }),
    makeMp4({ seconds: 0 }),
    makeMp4({ kind: "text" }),
    makeMp4().slice(0, -1), // broken off
    makeMp4().slice(0, 20),
    new TextEncoder().encode("<!doctype html><title>video.mp4</title>"),
    new Uint8Array(1000),
  ]) {
    expect(await send(file, MEDIA)).toEqual(refused);
  }
  expect(asked).toEqual([]);
  expect(await keys()).toEqual([]);
});

test("a failed conversion leaves nothing behind", async () => {
  const failures = [
    () => {
      throw new Error("9412");
    },
    () => new Uint8Array(100),
    () => makeMp4({ codec: "hvc1" }),
  ];
  for (const failure of failures) {
    expect(await send(makeMp4(), converter(failure).MEDIA)).toEqual({
      status: 400,
      code: "video_failed",
    });
  }
  expect(await keys()).toEqual([]);
});
