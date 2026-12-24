import { getCookie, getRequestHeader } from "@tanstack/react-start/server";
import { type Locale, locales } from "./locales";
import { getUser } from "./session";

/** The language of their account, else the one they picked, else the browser, else Dutch. */
export async function getLocale(): Promise<Locale> {
  const user = await getUser();
  if (user) return user.locale;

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
