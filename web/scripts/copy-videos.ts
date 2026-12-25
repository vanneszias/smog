// Copies videos from Mux to R2, for the move. Reads only at Mux. Safe to run again.
//   bun scripts/copy-videos.ts ids.txt --local
//   bun scripts/copy-videos.ts ids.txt --env staging
//   bun scripts/copy-videos.ts ids.txt --env production
// ids.txt has one Mux playback id per line. Needs ffmpeg, and online `wrangler login`.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const [listFile, ...where] = process.argv.slice(2);
const target = {
  "--local": ["smog-web-local", "--local"],
  "--env staging": ["smog-web-staging", "--remote"],
  "--env production": ["smog-web", "--remote", "--jurisdiction", "eu"],
}[where.join(" ")];
if (!listFile || !target) {
  console.error(
    "Use: copy-videos.ts <file with ids> --local | --env staging | --env production",
  );
  process.exit(1);
}
const [bucket = "", ...place] = target;
// Your own computer sometimes loses a file when two are saved at once.
const atOnce = place.includes("--local") ? 1 : 4;

/** Goes in an address and a key. The videos of the admin start with "smog-". */
const isPlaybackId = (id: string) =>
  /^[\w-]{10,100}$/.test(id) && !id.startsWith("smog-");

const r2 = (action: string, id: string, ...options: string[]) =>
  run(
    "bunx",
    [
      ...["wrangler", "r2", "object", action, `${bucket}/videos/${id}.mp4`],
      ...[...place, "--config", "wrangler.jsonc", ...options],
    ],
    {
      cwd: join(import.meta.dirname, ".."),
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true", FORCE_COLOR: "0" },
    },
  );

async function isCopied(id: string) {
  try {
    await r2("get", id, "--file", "/dev/null");
    return true;
  } catch (error) {
    if (String(error).includes("key does not exist")) return false;
    throw error;
  }
}

/** The line that matters. A command that fails gives a lot of text. */
function reason(error: unknown) {
  const { stderr, message } = error as { stderr?: string; message: string };
  const lines = (stderr || message).trim().split("\n");
  return lines.find((line) => line.includes("[ERROR]")) ?? lines.at(-1);
}

async function readText(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Mux answered ${response.status}`);
  return response.text();
}

/**
 * The biggest picture, and the sound. Give ffmpeg the list with all sizes, and it opens
 * them all, stops halfway, and warns about broken pictures in the ones we do not want.
 */
async function findBest(id: string) {
  const list = await readText(`https://stream.mux.com/${id}.m3u8`);
  const [best] = [
    ...list.matchAll(/^#EXT-X-STREAM-INF:.*RESOLUTION=\d+x(\d+).*\n(\S+)/gm),
  ]
    .map(([, height, url]) => ({ height: Number(height), url: String(url) }))
    .sort((a, b) => b.height - a.height);
  if (!best) throw new Error("no video in the playlist");
  const sound = /^#EXT-X-MEDIA:TYPE=AUDIO.*URI="([^"]+)"/m.exec(list)?.[1];
  const parts = (await readText(best.url)).matchAll(/^#EXTINF:([\d.]+)/gm);
  const seconds = [...parts].reduce((sum, [, part]) => sum + Number(part), 0);
  return { ...best, sound, seconds };
}

type Best = Awaited<ReturnType<typeof findBest>>;

async function startOf(url: string) {
  const { stdout } = await run("ffprobe", [
    ...["-v", "error", "-of", "csv=p=0"],
    ...["-show_entries", "stream=start_time", url],
  ]);
  return Number(stdout.trim());
}

/**
 * At Mux the picture starts about 0.1 second after the sound. An iPhone would show nothing
 * then, on every loop. So we leave out that bit of sound, and both still run together.
 */
async function download({ url, sound }: Best, file: string) {
  const late = sound ? (await startOf(url)) - (await startOf(sound)) : 0;
  await run("ffmpeg", [
    ...["-nostdin", "-v", "error", "-y", "-i", url],
    ...(sound ? ["-ss", String(Math.max(0, late)), "-i", sound] : []),
    ...["-map", "0:v:0", "-map", sound ? "1:a:0" : "0:a:0?"],
    ...["-c", "copy", "-movflags", "+faststart", file],
  ]);
}

/** Says what is wrong with the copy, by playing all of it. */
async function check({ seconds, height }: Best, file: string) {
  const { stdout } = await run("ffprobe", [
    ...["-v", "error", "-of", "json"],
    ...["-show_entries", "format=duration:stream=codec_name,height", file],
  ]);
  const { streams, format } = JSON.parse(stdout) as {
    streams: { codec_name: string; height?: number }[];
    format: { duration: string };
  };
  const codecs = streams.map((stream) => stream.codec_name).join(" and ");
  if (!["h264", "h264 and aac"].includes(codecs)) throw new Error(codecs);
  if (streams[0]?.height !== height) throw new Error("not the biggest size");
  if (Math.abs(Number(format.duration) - seconds) > 0.2) {
    throw new Error(`${format.duration} seconds instead of ${seconds}`);
  }
  const played = await run("ffmpeg", [
    ...["-nostdin", "-v", "warning", "-xerror"],
    ...["-i", file, "-f", "null", "-"],
  ]);
  if (played.stderr) throw new Error(played.stderr);
}

async function copy(id: string, folder: string) {
  if (!isPlaybackId(id)) throw new Error("not a playback id");
  if (await isCopied(id)) return "was there already";
  const best = await findBest(id);
  const file = join(folder, `${id}.mp4`);
  await download(best, file);
  await check(best, file);
  await r2("put", id, "--file", file, "--content-type", "video/mp4");
  await rm(file);
  return `copied, ${best.height} high, ${best.seconds.toFixed(1)} s`;
}

const lines = (await readFile(listFile, "utf8")).split("\n");
const ids = [...new Set(lines.map((line) => line.trim()).filter(Boolean))];
const failed: string[] = [];
const folder = await mkdtemp(join(tmpdir(), "smog-videos-"));
const queue = ids.entries();

await Promise.all(
  Array.from({ length: atOnce }, async () => {
    for (const [index, id] of queue) {
      const result = await copy(id, folder).catch((error) => {
        failed.push(id);
        return `FAILED: ${reason(error)}`;
      });
      console.log(`${index + 1}/${ids.length} ${id} ${result}`);
    }
  }),
);
await rm(folder, { recursive: true });

console.log(`${ids.length - failed.length} of ${ids.length} videos are in R2.`);
if (failed.length) {
  console.error(`Failed:\n${failed.join("\n")}`);
  process.exit(1);
}
