import { logError } from "../../log";
import { requireAdmin } from "../../session";
import { Refused } from "../refused";
import { readMp4 } from "./mp4";
import {
  maxVideoBytes,
  maxVideoSeconds,
  ownVideos,
  waitingVideos,
} from "./rules";

declare const __LOCAL__: boolean; // see vite.config.ts

type Files = Pick<Env, "FILES"> & { MEDIA?: MediaBinding };

/** Streams the file to R2, because 100 MB does not fit in our memory. */
async function keepUpload({ FILES }: Files, request: Request, key: string) {
  const size = Number(request.headers.get("Content-Length"));
  if (!request.body || !size || size >= maxVideoBytes) {
    throw new Refused("bad_video");
  }
  // R2 wants to know the size first. This also stops a file that is bigger than it said.
  const { readable, writable } = new FixedLengthStream(size);
  await Promise.all([request.body.pipeTo(writable), FILES.put(key, readable)]);
}

/** Makes an MP4 that every phone plays, at most 1080 high. */
async function convert({ FILES, MEDIA }: Files, from: string, to: string) {
  const file = await FILES.get(from);
  if (!file) throw new Error("The upload is gone");
  // Cloudflare converts only online. On your own computer the video stays as it is.
  if (!MEDIA && !__LOCAL__) throw new Error("The binding MEDIA is missing");
  const video = MEDIA
    ? await MEDIA.input(file.body)
        .transform({ height: 1080, fit: "scale-down" })
        .output({ mode: "video" })
        .media()
    : file.body;
  await FILES.put(to, video, { httpMetadata: { contentType: "video/mp4" } });
  if (!(await readMp4(FILES, to))?.isH264) {
    await FILES.delete(to);
    throw new Error("The new video is not H.264");
  }
}

/** Gives the key of the new video. When no gesture uses it, it goes away at night. */
export async function addVideo(env: Files, request: Request): Promise<string> {
  const id = crypto.randomUUID();
  const upload = waitingVideos + id;
  const video = `${ownVideos}${id}.mp4`;
  try {
    await keepUpload(env, request, upload);
    const found = await readMp4(env.FILES, upload);
    // Also refuses a file that does not say how long it is.
    if (!found || !(found.seconds > 0 && found.seconds <= maxVideoSeconds)) {
      throw new Refused("bad_video");
    }
    await convert(env, upload, video).catch((error) => {
      logError("[video] Failed to convert:", error);
      throw new Refused("video_failed");
    });
    return video;
  } finally {
    // Still there? Then the job of the night takes it away.
    await env.FILES.delete(upload).catch((error) =>
      logError("[video] Failed to delete an upload:", error),
    );
  }
}

/** Answers the upload of the admin form with the key, or with the code of what is wrong. */
export async function answerUpload(
  env: Files,
  request: Request,
): Promise<Response> {
  try {
    await requireAdmin();
    return Response.json({ video: await addVideo(env, request) });
  } catch (error) {
    if (error instanceof Refused) {
      const isStranger = ["signed_out", "not_allowed"].includes(error.code);
      return Response.json(
        { code: error.code },
        { status: isStranger ? 403 : 400 },
      );
    }
    logError("[video] Failed to upload:", error);
    return Response.json({ code: "failed" }, { status: 500 });
  }
}
