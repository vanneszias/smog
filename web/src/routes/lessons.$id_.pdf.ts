import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { answerFile, openForTeacher } from "../features/teaching/guard";
import { getLesson } from "../features/teaching/lessons";
import { lessonHtml, pdfName, printPdf } from "../features/teaching/pdf";

export const Route = createFileRoute("/lessons/$id_/pdf")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        answerFile(async () => {
          const { pathname, search, searchParams } = new URL(request.url);
          const { locale } = await openForTeacher(pathname + search);
          const lesson = await getLesson(env.DB, params.id);
          const withNotes = searchParams.get("notes") === "1";
          const page = await lessonHtml(env, lesson, locale, withNotes);
          return {
            body: await printPdf(env.BROWSER, page),
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": `inline; filename="${pdfName(lesson.name)}"`,
            },
          };
        }),
    },
  },
});
