import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { html } from "hono/html";
import { gesture, listItem, teacherNote } from "../../db/schema";
import type { Locale } from "../../locales";
import { texts } from "../../texts";
import { listGestures } from "../gestures/gestures";
import type { List } from "../lists/lists";
import { Refused } from "../refused";
import { maxPdfGestures } from "./rules";

const maxDrawingBytes = 15 * 1024 * 1024; // all together, or the Worker runs out of memory

const style = html`<style>
  body { font: 10pt/1.4 sans-serif; margin: 0; }
  h1 { font-size: 18pt; margin: 0 0 4mm; }
  table { border-collapse: collapse; width: 100%; }
  tr { break-inside: avoid; }
  th, td { border: 1px solid; padding: 3mm; text-align: left; vertical-align: top; }
  th { font-size: 14pt; width: 35%; }
  img { display: block; margin-top: 2mm; max-height: 35mm; max-width: 100%; }
  small { font-size: 8pt; font-weight: normal; }
  p { margin: 0 0 2mm; }
  p, dd { overflow-wrap: anywhere; white-space: pre-line; }
  dl { display: grid; grid-template-columns: 10mm 1fr; margin: 0; }
  dd { margin: 0; }
</style>`;

/** The drawings go inside the page, so the browser has nothing to load. */
async function loadDrawings(files: R2Bucket, keys: string[]) {
  let total = 0;
  const drawings = await Promise.all(
    keys.map(async (key) => {
      const file = await files.get(key);
      if (!file) return [key, undefined] as const;
      total += file.size;
      if (total > maxDrawingBytes) throw new Refused("pdf_too_big");
      const data = Buffer.from(await file.arrayBuffer()).toString("base64");
      const type = file.httpMetadata?.contentType;
      return [key, `data:${type};base64,${data}`] as const;
    }),
  );
  return new Map(drawings);
}

/** The page we print. `html` escapes every value. */
export async function lessonHtml(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  lesson: List,
  locale: Locale,
  withNotes: boolean,
): Promise<string> {
  if (lesson.gestures.length > maxPdfGestures) throw new Refused("pdf_too_big");
  const [{ gestures }, noteRows] = await Promise.all([
    listGestures(DB, locale),
    drizzle(DB)
      .select({ slug: gesture.slug, note: teacherNote })
      .from(listItem)
      .innerJoin(gesture, eq(gesture.id, listItem.gestureId))
      .innerJoin(teacherNote, eq(teacherNote.gestureId, gesture.id))
      .where(eq(listItem.listId, lesson.id)),
  ]);
  const gestureOf = new Map(gestures.map((found) => [found.slug, found]));
  const noteOf = new Map(noteRows.map(({ slug, note }) => [slug, note]));
  const keysOf = (slug: string) =>
    [noteOf.get(slug)?.drawing1, noteOf.get(slug)?.drawing2].filter(
      (key) => key != null,
    );
  const drawings = await loadDrawings(FILES, lesson.gestures.flatMap(keysOf));

  const rows = lesson.gestures.map((slug) => {
    const found = gestureOf.get(slug);
    const note = noteOf.get(slug);
    const pictures = keysOf(slug).flatMap((key) => drawings.get(key) ?? []);
    const lines = withNotes
      ? [
          ["HC", note?.handshape],
          ["PL", note?.place],
          ["OR", note?.orientation],
          ["BW", note?.movement],
          ["", note?.note],
        ].filter(([, text]) => text)
      : [];
    return html`<tr>
      <th scope="row">
        ${found?.name}
        ${pictures.map((src) => html`<img src="${src}" alt="">`)}
        ${pictures.length > 0 && note?.drawingCredit && html`<small>© ${note.drawingCredit}</small>`}
      </th>
      <td>
        ${found?.description && html`<p>${found.description}</p>`}
        ${found?.keywords.length ? html`<p>${texts[locale].keywords}: ${found.keywords.join(", ")}</p>` : ""}
        ${lines.length > 0 && html`<dl>${lines.map(([label, text]) => html`<dt>${label}</dt><dd>${text}</dd>`)}</dl>`}
      </td>
    </tr>`;
  });

  return String(
    await html`<!DOCTYPE html>
<html lang="${locale}">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
    <title>${lesson.name}</title>
    ${style}
  </head>
  <body>
    <h1>${lesson.name}</h1>
    ${lesson.notes && html`<p>${lesson.notes}</p>`}
    <table><tbody>${rows}</tbody></table>
  </body>
</html>`,
  );
}

export async function printPdf(browser: Env["BROWSER"], page: string) {
  const answer = await browser.quickAction("pdf", {
    html: page,
    setJavaScriptEnabled: false,
    cacheTTL: 0,
    pdfOptions: {
      format: "a4",
      margin: { top: "15mm", right: "15mm", bottom: "18mm", left: "15mm" },
      displayHeaderFooter: true,
      headerTemplate: "<span></span>", // else the browser prints a date
      footerTemplate:
        '<div style="font-size: 9px; text-align: center; width: 100%"><span class="pageNumber"></span></div>',
    },
  });
  // The answer can hold a piece of the page, so it stays out of the log.
  if (!answer.ok || !answer.body) {
    throw new Error(`The browser answered ${answer.status}`);
  }
  return answer.body;
}

/** "Les 1: café" becomes "Les-1-cafe.pdf". */
export const pdfName = (name: string) =>
  `${
    name
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "") || "lesson"
  }.pdf`;
