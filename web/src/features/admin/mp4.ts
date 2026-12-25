// An MP4 or MOV is a row of boxes. Each one starts with its size and a name of 4 letters.
// The box "moov" says what is in the file. It can be at the end, so we only read what we need.

const maxMoov = 8_000_000; // a minute of video needs far less
const maxBoxes = 50; // a real file has less than ten. Stops a file that wants to keep us busy.

const nameAt = (view: DataView, at: number) =>
  String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(at + i)));

/** What is in the boxes at this path. */
function open(view: DataView, [name, ...rest]: string[]): DataView[] {
  if (!name) return [view];
  const found: DataView[] = [];
  for (let at = 0; at + 8 <= view.byteLength; ) {
    const size = view.getUint32(at);
    if (size < 8 || at + size > view.byteLength) break;
    if (nameAt(view, at + 4) === name) {
      const inside = new DataView(
        view.buffer,
        view.byteOffset + at + 8,
        size - 8,
      );
      found.push(...open(inside, rest));
    }
    at += size;
  }
  return found;
}

async function read(
  files: R2Bucket,
  key: string,
  offset: number,
  length: number,
) {
  const part = await files.get(key, { range: { offset, length } });
  return new DataView((await part?.arrayBuffer()) ?? new ArrayBuffer(0));
}

async function readMoov(files: R2Bucket, key: string) {
  const fileSize = (await files.head(key))?.size ?? 0;
  let at = 0;
  for (let i = 0; i < maxBoxes && at + 16 <= fileSize; i++) {
    const start = await read(files, key, at, 16);
    const short = start.getUint32(0);
    const size = short === 1 ? Number(start.getBigUint64(8)) : short; // 1 means: the real size comes next
    if (nameAt(start, 4) === "moov") {
      if (size <= 8 || size > maxMoov || at + size > fileSize) return;
      return read(files, key, at + 8, size - 8);
    }
    if (size < 8) return;
    at += size;
  }
}

/** Looks at the bytes, not at the name. Nothing when it is no MP4 or MOV with a video in it. */
export async function readMp4(files: R2Bucket, key: string) {
  const moov = await readMoov(files, key);
  if (!moov) return;
  try {
    const track = open(moov, ["trak"]).find((trak) =>
      open(trak, ["mdia", "hdlr"]).some((hdlr) => nameAt(hdlr, 8) === "vide"),
    );
    const [header] = open(moov, ["mvhd"]);
    const [codecs] = track ? open(track, ["mdia", "minf", "stbl", "stsd"]) : [];
    if (!header || !codecs) return;
    const isLong = header.getUint8(0) === 1; // version 1 has bigger numbers
    const seconds = isLong
      ? Number(header.getBigUint64(24)) / header.getUint32(20)
      : header.getUint32(16) / header.getUint32(12);
    // "avc1" and "avc3" are H.264. An iPhone can also make "hvc1", and not every phone plays that.
    return { seconds, isH264: nameAt(codecs, 12).startsWith("avc") };
  } catch (error) {
    if (error instanceof RangeError) return; // a box is shorter than it should be
    throw error;
  }
}
