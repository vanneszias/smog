import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import { cleanUp } from "./cleanup";
import { day } from "./sponsoring/rules";

const used = "videos/smog-00000000-0000-0000-0000-000000000001.mp4";
const unused = "videos/smog-00000000-0000-0000-0000-000000000002.mp4";
const copied = "videos/NotInUseYetButCopiedFromMux.mp4";
const upload = "uploads/00000000-0000-0000-0000-000000000003";

afterEach(() => vi.restoreAllMocks());

const videoKeys = async () =>
  (await env.FILES.list()).objects.map(({ key }) => key).sort();

test("removes old videos without a gesture, and uploads that broke off", async () => {
  for (const key of [used, unused, copied, upload]) {
    await env.FILES.put(key, "x");
  }
  await env.DB.prepare("UPDATE gesture SET video = ?1 WHERE slug = 'aap'")
    .bind(used)
    .run();

  await cleanUp(env);
  expect(await videoKeys()).toHaveLength(4); // all younger than a day

  const tomorrow = Date.now() + day + 1000;
  vi.spyOn(Date, "now").mockReturnValue(tomorrow);
  await cleanUp(env);
  expect(await videoKeys()).toEqual([copied, used].sort());
});
