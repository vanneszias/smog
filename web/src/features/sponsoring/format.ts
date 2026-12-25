import type { Locale } from "../../locales";

const regions = { nl: "nl-BE", en: "en-BE", fr: "fr-BE" };

export const formatMoney = (cents: number, locale: Locale) =>
  new Intl.NumberFormat(regions[locale], {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);

export const formatDate = (time: number, locale: Locale) =>
  new Intl.DateTimeFormat(regions[locale], {
    dateStyle: "long",
    timeZone: "Europe/Brussels",
  }).format(time);
