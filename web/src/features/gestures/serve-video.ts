/** Is this ETag in the header? `W/` makes no difference here. */
const hasEtag = (header: string | null, etag: string) =>
  header
    ?.split(",")
    .map((value) => value.trim().replace(/^W\//, ""))
    .some((value) => value === etag || value === "*") ?? false;

/**
 * The bytes a player asks for, like `bytes=0-1`, `bytes=500-` or `bytes=-500`.
 * Nothing when we do not understand it or it asks for more parts: then it gets the whole file.
 */
function readRange(header: string, size: number) {
  const [, first, last] = /^bytes=(\d*)-(\d*)$/i.exec(header.trim()) ?? [];
  if (first) {
    if (last && Number(last) < Number(first)) return;
    const end = last ? Math.min(Number(last), size - 1) : size - 1;
    return { offset: Number(first), length: end - Number(first) + 1 };
  }
  if (!last) return;
  const length = Math.min(Number(last), size);
  return { offset: size - length, length };
}

/** A video for everyone. Players ask for it in parts, and Safari plays nothing without them. */
export async function serveVideo(
  files: R2Bucket,
  request: Request,
  name: string,
): Promise<Response> {
  // Only this folder: drawings, logos and new uploads are in others.
  const key = `videos/${name}`;
  const file = /^[\w-]+\.mp4$/.test(name) ? await files.head(key) : null;
  if (!file) return new Response(null, { status: 404 });

  const { size, httpEtag } = file;
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    // Another video gets another name.
    "Cache-Control": "public, max-age=31536000, immutable",
    ETag: httpEtag,
    "X-Content-Type-Options": "nosniff",
  });
  if (hasEtag(request.headers.get("If-None-Match"), httpEtag)) {
    return new Response(null, { status: 304, headers });
  }

  headers.set("Content-Type", "video/mp4");
  headers.set("Content-Length", String(size));
  if (request.method === "HEAD") return new Response(null, { headers });

  const ifRange = request.headers.get("If-Range");
  const isSameFile = !ifRange || ifRange === httpEtag;
  const range =
    isSameFile && readRange(request.headers.get("Range") ?? "", size);
  if (range && (range.offset >= size || range.length === 0)) {
    return new Response(null, {
      status: 416,
      headers: { "Accept-Ranges": "bytes", "Content-Range": `bytes */${size}` },
    });
  }

  const found = await files.get(key, range ? { range } : undefined);
  if (!found) return new Response(null, { status: 404 });
  if (!range) return new Response(found.body, { headers });

  const { offset, length } = range;
  headers.set("Content-Length", String(length));
  headers.set(
    "Content-Range",
    `bytes ${offset}-${offset + length - 1}/${size}`,
  );
  return new Response(found.body, { status: 206, headers });
}
