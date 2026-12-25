import type { Locale } from "../../locales";

const regions = { nl: "nl-BE", en: "en-BE", fr: "fr-BE" };

export const formatMoney = (cents: number, locale: Locale) =>
  new Intl.NumberFormat(regions[locale], {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);

/** With the time, for a proof. */
export const formatDateTime = (time: number, locale: Locale) =>
  new Intl.DateTimeFormat(regions[locale], {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Brussels",
  }).format(time);

/** How many days on the calendar in Belgium. The same day is 0. */
export function daysBetween(from: number, until: number) {
  const dayOf = (time: number) =>
    Date.parse(
      new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(
        time,
      ),
    );
  return Math.round((dayOf(until) - dayOf(from)) / 86_400_000);
}

export const formatDate = (time: number, locale: Locale) =>
  new Intl.DateTimeFormat(regions[locale], {
    dateStyle: "long",
    timeZone: "Europe/Brussels",
  }).format(time);
