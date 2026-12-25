import { isNotFound, notFound, redirect } from "@tanstack/react-router";
import { getLocale } from "../../locale";
import { logError } from "../../log";
import { getUser } from "../../session";
import { texts } from "../../texts";
import type { User } from "../account/account";
import { Refused } from "../refused";

/** Opens a page or a file for a teacher. For anyone else it does not exist. */
export async function openForTeacher(back: string): Promise<User> {
  const user = await getUser();
  if (!user) throw redirect({ to: "/sign-in", search: { back } });
  if (user.role === "user") throw notFound();
  return user;
}

/** Answers with a private file, or says in plain text why not. */
export async function answerFile(
  load: () => Promise<{ body: BodyInit; headers: Record<string, string> }>,
): Promise<Response> {
  try {
    const { body, headers } = await load();
    return new Response(body, {
      headers: {
        ...headers,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof Response) throw error; // to the sign-in page
    const t = texts[await getLocale()];
    if (error instanceof Refused && error.code !== "not_found") {
      return new Response(t.refused[error.code], { status: 409 });
    }
    if (isNotFound(error) || error instanceof Refused) {
      return new Response(t.notFoundHelp, { status: 404 });
    }
    logError("[file] Failed to answer:", error);
    return new Response(t.failed, { status: 500 });
  }
}
