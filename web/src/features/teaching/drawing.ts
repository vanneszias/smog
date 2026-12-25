export const maxBytes = 512 * 1024;
const maxSide = 1200; // pixels

const pngStart = 0x89504e470d0a1a0an;
const IHDR = 0x49484452;
const IEND = 0x49454e44;

/** A PNG starts with its size, and its last part is IEND. */
export function pngSize(view: DataView) {
  const size = view.byteLength;
  if (size < 45 || view.getBigUint64(0) !== pngStart) return;
  if (view.getUint32(12) !== IHDR || view.getUint32(size - 8) !== IEND) return;
  return [view.getUint32(16), view.getUint32(20)] as const;
}

/** Every part of a JPEG says how long it is. We walk to the one with the size. */
export function jpegSize(view: DataView) {
  const end = view.byteLength - 2;
  if (end < 4 || view.getUint16(0) !== 0xffd8) return;
  if (view.getUint16(end) !== 0xffd9) return;
  for (let at = 2; at + 9 <= end; at += 2 + view.getUint16(at + 2)) {
    const marker = view.getUint16(at);
    if (marker < 0xffc0 || marker === 0xffda) return; // the picture itself
    if (marker <= 0xffc2) {
      return [view.getUint16(at + 7), view.getUint16(at + 5)] as const;
    }
  }
}

/** Looks at the bytes, not at what the browser says. Nothing when we do not take it. */
export function drawingType(bytes: ArrayBuffer) {
  if (bytes.byteLength > maxBytes) return;
  const view = new DataView(bytes);
  const png = pngSize(view);
  const [width, height] = png ?? jpegSize(view) ?? [0, 0];
  if (!width || !height || width > maxSide || height > maxSide) return;
  return png ? "image/png" : "image/jpeg";
}
