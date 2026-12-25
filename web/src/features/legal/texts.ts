import type { Locale } from "../../locales";

type LegalLinks = {
  privacy: string;
  terms: string;
  lastChanged: string;
  signIn: string;
  pay: string;
};

/** What points to the two texts. The texts themselves are in the .md files. */
export const legalLinks: Record<Locale, LegalLinks> = {
  nl: {
    privacy: "Privacy",
    terms: "Voorwaarden",
    lastChanged: "Laatst veranderd op",
    signIn:
      "Log je in, dan gelden onze [voorwaarden](/terms). Lees ook wat we met je gegevens doen: [privacy](/privacy).",
    pay: "Betaal je, dan gelden onze [voorwaarden](/terms). Daar lees je ook hoe je je als consument binnen 14 dagen kunt bedenken. Wat we met je gegevens doen, lees je bij [privacy](/privacy).",
  },
  en: {
    privacy: "Privacy",
    terms: "Terms",
    lastChanged: "Last changed on",
    signIn:
      "When you sign in, our [terms](/terms) apply. Also read what we do with your data: [privacy](/privacy).",
    pay: "When you pay, our [terms](/terms) apply. They also say how you can change your mind within 14 days as a consumer. What we do with your data is under [privacy](/privacy).",
  },
  fr: {
    privacy: "Vie privée",
    terms: "Conditions",
    lastChanged: "Dernière modification le",
    signIn:
      "Si vous vous connectez, nos [conditions](/terms) s'appliquent. Lisez aussi ce que nous faisons avec vos données : [vie privée](/privacy).",
    pay: "Si vous payez, nos [conditions](/terms) s'appliquent. Vous y lisez aussi comment changer d'avis dans les 14 jours comme consommateur. Ce que nous faisons avec vos données se trouve sous [vie privée](/privacy).",
  },
};
