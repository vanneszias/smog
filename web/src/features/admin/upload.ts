import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { requireAdmin } from "../../session";
import { createUpload, readVideo, UploadId } from "./mux";

const startUpload = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  return createUpload(getRequestUrl().origin);
});

const isVideoReady = createServerFn()
  .validator(UploadId)
  .handler(async ({ data }) => {
    await requireAdmin();
    return Boolean(await readVideo(data));
  });

/** Sends the file straight to Mux. Gives the id of the upload. */
export async function sendVideo(file: File) {
  const { id, url } = await startUpload();
  const { ok } = await fetch(url, { method: "PUT", body: file });
  if (!ok) throw new Error("video_failed");
  return id;
}

/** Waits until Mux can play it. */
export async function waitForVideo(id: string) {
  while (!(await isVideoReady({ data: id }))) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
