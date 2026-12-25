/** One box of an MP4: its size, its name, and what is in it. */
function box(name: string, ...inside: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const size = inside.reduce((sum, { length }) => sum + length, 8);
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, size);
  bytes.set(new TextEncoder().encode(name), 4);
  let at = 8;
  for (const part of inside) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

const numbers = (...values: number[]) => {
  const view = new DataView(new ArrayBuffer(values.length * 4));
  for (const [i, value] of values.entries()) view.setUint32(i * 4, value);
  return new Uint8Array(view.buffer);
};
const name = (text: string) => new TextEncoder().encode(text);

const track = (kind: string, codec: string) =>
  box(
    "trak",
    box(
      "mdia",
      box("hdlr", numbers(0, 0), name(kind)),
      box("minf", box("stbl", box("stsd", numbers(0, 1), box(codec)))),
    ),
  );

/** The smallest file with all we look at. The sound comes first, "moov" last. */
export const makeMp4 = ({ codec = "avc1", seconds = 10, kind = "vide" } = {}) =>
  new Uint8Array([
    ...box("ftyp", name("isom")),
    ...box("mdat", new Uint8Array(100)),
    ...box(
      "moov",
      box("mvhd", numbers(0, 0, 0, 1000, seconds * 1000)),
      track("soun", "mp4a"),
      track(kind, codec),
    ),
  ]);
