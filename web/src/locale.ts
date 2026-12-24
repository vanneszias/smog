import { getCookie, getRequestHeader } from "@tanstack/react-start/server";
import { type Locale, locales } from "./db/schema";

/** The language they picked, else the one their browser asks for, else Dutch. */
export function getLocale(): Locale {
  const fromBrowser = (getRequestHeader("accept-language") ?? "")
    .split(",")
    .map((part) => {
      const [tag = "", q = "1"] = part.trim().split(";q=");
      return { language: tag.split("-")[0]?.toLowerCase(), q: Number(q) };
    })
    .sort((a, b) => b.q - a.q)
    .map(({ language }) => language);

  for (const wanted of [getCookie("locale"), ...fromBrowser]) {
    const locale = locales.find((l) => l === wanted);
    if (locale) return locale;
  }
  return "nl";
}
