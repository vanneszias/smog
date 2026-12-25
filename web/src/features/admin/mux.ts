import { env } from "cloudflare:workers";
import { z } from "zod";
import { Refused } from "../refused";

// Never delete a video here: the old app and staging share them.

/** Secrets, so they can be missing. */
const keys = () => env as { MUX_TOKEN_ID?: string; MUX_TOKEN_SECRET?: string };

export function canUpload() {
  const { MUX_TOKEN_ID, MUX_TOKEN_SECRET } = keys();
  return Boolean(MUX_TOKEN_ID && MUX_TOKEN_SECRET);
}

async function callMux<T>(path: string, body?: object): Promise<T> {
  if (!canUpload()) throw new Refused("video_failed");
  const { MUX_TOKEN_ID, MUX_TOKEN_SECRET } = keys();
  const response = await fetch(`https://api.mux.com/video/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${btoa(`${MUX_TOKEN_ID}:${MUX_TOKEN_SECRET}`)}`,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Mux answered ${response.status}`);
  return ((await response.json()) as { data: T }).data;
}

/** The browser sends the file to this url. */
export async function createUpload(origin: string) {
  const { id, url } = await callMux<{ id: string; url: string }>("uploads", {
    cors_origin: origin,
    timeout: 3600,
    new_asset_settings: {
      playback_policies: ["public"],
      static_renditions: [{ resolution: "highest" }],
    },
  });
  return { id, url };
}

export const UploadId = z.string().regex(/^\w[\w-]{0,99}$/); // it goes in an address

export type Video = { assetId: string; playbackId: string };

/** The video of an upload, or nothing when Mux is still busy. */
export async function readVideo(uploadId: string): Promise<Video | undefined> {
  const upload = await callMux<{ status: string; asset_id?: string }>(
    `uploads/${UploadId.parse(uploadId)}`,
  );
  if (upload.status === "waiting") return;
  if (!upload.asset_id) throw new Refused("video_failed");

  const asset = await callMux<{
    id: string;
    status: string;
    playback_ids?: { id: string; policy: string }[];
  }>(`assets/${upload.asset_id}`);
  if (asset.status === "preparing") return;
  const playbackId = asset.playback_ids?.find(
    ({ policy }) => policy === "public",
  )?.id;
  if (asset.status !== "ready" || !playbackId) {
    throw new Refused("video_failed");
  }
  return { assetId: asset.id, playbackId };
}
