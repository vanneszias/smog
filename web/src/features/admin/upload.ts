import { maxVideoBytes } from "./rules";

/** Sends the file to our server, which makes an MP4 of it. Gives the key of the video. */
export async function sendVideo(file: File): Promise<string> {
  if (file.size >= maxVideoBytes) throw new Error("bad_video");
  const response = await fetch("/admin/videos", { method: "PUT", body: file });
  const answer = (await response.json()) as { video?: string; code?: string };
  if (!answer.video) throw new Error(answer.code);
  return answer.video;
}
