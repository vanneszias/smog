export const locales = ["nl", "en", "fr"] as const;
export type Locale = (typeof locales)[number];
