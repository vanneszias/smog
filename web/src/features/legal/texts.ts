import type { Locale } from "../../locales";

type LegalLinks = {
  privacy: string;
  terms: string;
  lastChanged: string;
  signIn: string;
  pay: string;
  withdraw: string;
};

/**
 * What points to the two texts. The texts themselves are in the .md files. The law gives
 * the words of `withdraw` (Code of Economic Law, VI.61/2), so do not change those.
 */
export const legalLinks: Record<Locale, LegalLinks> = {
  nl: {
    privacy: "Privacy",
    terms: "Voorwaarden",
    lastChanged: "Laatst veranderd op",
    signIn:
      "Log je in, dan gelden onze [voorwaarden](/terms). Lees ook wat we met je gegevens doen: [privacy](/privacy).",
    pay: "Betaal je, dan gelden onze [voorwaarden](/terms). Bedenk je je als consument binnen 14 dagen? Dan kun je [hier de overeenkomst herroepen](/sponsor/withdraw). Wat we met je gegevens doen, lees je bij [privacy](/privacy).",
    withdraw: "Hier de overeenkomst herroepen",
  },
  en: {
    privacy: "Privacy",
    terms: "Terms",
    lastChanged: "Last changed on",
    signIn:
      "When you sign in, our [terms](/terms) apply. Also read what we do with your data: [privacy](/privacy).",
    pay: "When you pay, our [terms](/terms) apply. Do you change your mind within 14 days as a consumer? Then you can [withdraw from the contract here](/sponsor/withdraw). What we do with your data is under [privacy](/privacy).",
    withdraw: "Withdraw from the contract here",
  },
  fr: {
    privacy: "Vie privée",
    terms: "Conditions",
    lastChanged: "Dernière modification le",
    signIn:
      "Si vous vous connectez, nos [conditions](/terms) s'appliquent. Lisez aussi ce que nous faisons avec vos données : [vie privée](/privacy).",
    pay: "Si vous payez, nos [conditions](/terms) s'appliquent. Vous changez d'avis dans les 14 jours comme consommateur ? Vous pouvez [renoncer au contrat ici](/sponsor/withdraw). Ce que nous faisons avec vos données se trouve sous [vie privée](/privacy).",
    withdraw: "Renoncer au contrat ici",
  },
};
