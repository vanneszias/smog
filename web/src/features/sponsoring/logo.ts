import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sponsorship } from "../../db/schema";
import { Refused } from "../refused";
import { jpegSize, pngSize } from "../teaching/drawing";
import { maxLogoBytes } from "./rules";
import { isShown } from "./shown";

const RIFF = 0x52494646;
const WEBP = 0x57454250;

/** A WebP says how long it is, right after the first word. */
const isWebp = (view: DataView) =>
  view.byteLength >= 20 &&
  view.getUint32(0) === RIFF &&
  view.getUint32(4, true) === view.byteLength - 8 &&
  view.getUint32(8) === WEBP;

/** Looks at the bytes, not at what the browser says. Nothing when we do not take it. */
export function logoType(bytes: ArrayBuffer) {
  if (bytes.byteLength > maxLogoBytes) return;
  const view = new DataView(bytes);
  if (pngSize(view)) return "image/png";
  if (jpegSize(view)) return "image/jpeg";
  if (isWebp(view)) return "image/webp";
}

/** Gives the key. A file that nobody uses goes away at night. */
export async function saveLogo(files: R2Bucket, file: File): Promise<string> {
  if (file.size > maxLogoBytes) throw new Refused("bad_logo");
  const bytes = await file.arrayBuffer();
  const contentType = logoType(bytes);
  if (!contentType) throw new Refused("bad_logo");
  const key = `logos/${crypto.randomUUID()}`;
  await files.put(key, bytes, { httpMetadata: { contentType } });
  return key;
}

/** Visitors only get the logo of a sponsor that is live. Admins get every logo. */
export async function getLogo(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  id: string,
  isAdmin: boolean,
): Promise<R2ObjectBody> {
  const key = `logos/${id}`;
  const [used] = await drizzle(DB)
    .select({ id: sponsorship.id })
    .from(sponsorship)
    .where(and(eq(sponsorship.logo, key), isAdmin ? undefined : isShown()))
    .limit(1);
  const file = used && (await FILES.get(key));
  if (!file) throw new Refused("not_found");
  return file;
}
