import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { canUpload, createUpload, readVideo } from "./mux";
import { refuses } from "./test-admin";

const fetchMock = vi.spyOn(globalThis, "fetch");
const answer = (...data: unknown[]) => {
  for (const item of data) {
    fetchMock.mockResolvedValueOnce(Response.json({ data: item }));
  }
};

beforeEach(() => {
  Object.assign(env, { MUX_TOKEN_ID: "id", MUX_TOKEN_SECRET: "secret" });
});
afterEach(() => fetchMock.mockReset());

test("asks for an upload that only our site can use", async () => {
  answer({ id: "up", url: "https://storage.example/up", status: "waiting" });
  expect(await createUpload("https://smog.example")).toEqual({
    id: "up",
    url: "https://storage.example/up",
  });
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  expect(url).toBe("https://api.mux.com/video/v1/uploads");
  expect(init).toMatchObject({
    method: "POST",
    headers: { Authorization: `Basic ${btoa("id:secret")}` },
  });
  expect(JSON.parse(String(init?.body))).toEqual({
    cors_origin: "https://smog.example",
    timeout: 3600,
    new_asset_settings: {
      playback_policies: ["public"],
      static_renditions: [{ resolution: "highest" }],
    },
  });
});

test("waits until the video is ready, and picks the public id", async () => {
  const upload = { status: "asset_created", asset_id: "as" };
  answer({ status: "waiting" });
  expect(await readVideo("up")).toBeUndefined();
  answer(upload, { id: "as", status: "preparing" });
  expect(await readVideo("up")).toBeUndefined();
  answer(upload, {
    id: "as",
    status: "ready",
    playback_ids: [
      { id: "secret", policy: "signed" },
      { id: "play", policy: "public" },
    ],
  });
  expect(await readVideo("up")).toEqual({ assetId: "as", playbackId: "play" });
  expect(fetchMock).toHaveBeenLastCalledWith(
    "https://api.mux.com/video/v1/assets/as",
    expect.objectContaining({ method: "GET" }),
  );
});

test("says when a video failed", async () => {
  for (const status of ["errored", "cancelled", "timed_out"]) {
    answer({ status });
    await refuses(readVideo("up"), "video_failed");
  }
  answer(
    { status: "asset_created", asset_id: "as" },
    { id: "as", status: "errored" },
  );
  await refuses(readVideo("up"), "video_failed");
});

test("never calls another address, and nothing without keys", async () => {
  await expect(readVideo("../assets")).rejects.toThrow();
  Object.assign(env, { MUX_TOKEN_ID: "" });
  expect(canUpload()).toBe(false);
  await refuses(createUpload("https://smog.example"), "video_failed");
  expect(fetchMock).not.toHaveBeenCalled();
});
