import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sponsorship } from "../../db/schema";
import { Refused } from "../refused";
import { jpegSize, pngSize } from "../teaching/drawing";
import { maxLogoBytes, maxLogoSide } from "./rules";
import { isShown } from "./shown";

const RIFF = 0x52494646;
const WEBP = 0x57454250;

const VP8 = 0x56503820;
const VP8L = 0x5650384c;
const VP8X = 0x56503858;

/** The size of one part of a WebP. */
function partSize(view: DataView, name: number, at: number, length: number) {
  const word = (from: number) => view.getUint16(at + from, true);
  if (name === VP8X && length >= 10) {
    // Three bytes each. Is the third one not 0? Then it is far too big.
    const side = (from: number) =>
      word(from) + view.getUint8(at + from + 2) * 0x10000 + 1;
    return [side(4), side(7)] as const;
  }
  if (name === VP8 && length >= 10) {
    const isPicture = word(3) === 0x019d && view.getUint8(at + 5) === 0x2a;
    return isPicture
      ? ([word(6) & 0x3fff, word(8) & 0x3fff] as const)
      : undefined;
  }
  if (name === VP8L && length >= 5 && view.getUint8(at) === 0x2f) {
    const bits = view.getUint32(at + 1, true);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1] as const;
  }
}

/** A WebP is a row of parts. Nothing without a picture, so an animation is not one. */
function webpSize(view: DataView) {
  const end = view.byteLength;
  if (end < 20 || view.getUint32(0) !== RIFF || view.getUint32(8) !== WEBP)
    return;
  if (view.getUint32(4, true) !== end - 8) return;
  let [width, height, hasPicture] = [0, 0, false];
  for (let at = 12; at + 8 <= end; ) {
    const name = view.getUint32(at);
    const length = view.getUint32(at + 4, true);
    if (at + 8 + length > end) return;
    const size = partSize(view, name, at + 8, length);
    if (size) {
      // The whole and the picture in it can differ. Then the biggest counts.
      width = Math.max(width, size[0]);
      height = Math.max(height, size[1]);
      hasPicture ||= name !== VP8X;
    }
    at += 8 + length + (length % 2);
  }
  return hasPicture ? ([width, height] as const) : undefined;
}

/** Looks at the bytes, not at what the browser says. Nothing when we do not take it. */
export function logoType(bytes: ArrayBuffer) {
  if (bytes.byteLength > maxLogoBytes) return;
  const view = new DataView(bytes);
  const sizes = {
    "image/png": pngSize(view),
    "image/jpeg": jpegSize(view),
    "image/webp": webpSize(view),
  };
  for (const [type, size] of Object.entries(sizes)) {
    if (size)
      return size.every((n) => n > 0 && n <= maxLogoSide) ? type : undefined;
  }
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

/** The logo field of a form. Left empty, it comes as an empty file or as empty text. */
export function pickedLogo(form: FormData): File | undefined {
  const file = form.get("logo");
  return file instanceof File && file.size > 0 ? file : undefined;
}
