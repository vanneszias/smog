import { notFound, redirect } from "@tanstack/react-router";
import { requireAdmin } from "../../session";
import { Refused } from "../refused";
import { adminTexts } from "./texts";

/**
 * For reading a page. Signed out? Then to sign in. No admin? Then this page does not
 * exist. Gives the texts, so the title of the page is not in the code for visitors.
 */
export async function openAdminPage(back: string) {
  try {
    return adminTexts[(await requireAdmin()).locale];
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    throw error.code === "signed_out"
      ? redirect({ to: "/sign-in", search: { back } })
      : notFound();
  }
}

export const orNotFound = (error: unknown) => {
  throw error instanceof Refused ? notFound() : error;
};
