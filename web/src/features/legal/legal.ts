import type { Locale } from "../../locales";
import privacyEn from "./privacy.en.md?raw";
import privacyFr from "./privacy.fr.md?raw";
import privacyNl from "./privacy.nl.md?raw";
import { readBlocks } from "./read";
import termsEn from "./terms.en.md?raw";
import termsFr from "./terms.fr.md?raw";
import termsNl from "./terms.nl.md?raw";

/** Changed one of the texts? Change this date, and all three languages. */
export const lastChanged = "2026-12-25";

// The Dutch text counts, the others translate it. Only the server loads these.
export const legalTexts = {
  privacy: { nl: privacyNl, en: privacyEn, fr: privacyFr },
  terms: { nl: termsNl, en: termsEn, fr: termsFr },
} satisfies Record<string, Record<Locale, string>>;

export type LegalPage = keyof typeof legalTexts;

/** What a page needs to show one of them. */
export const getLegalText = (page: LegalPage, locale: Locale) => ({
  blocks: readBlocks(legalTexts[page][locale]),
  lastChanged,
});
