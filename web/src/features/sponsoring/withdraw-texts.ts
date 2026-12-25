import { useLoaderData } from "@tanstack/react-router";
import type { Locale } from "../../locales";

type WithdrawTexts = {
  title: string;
  intro: string;
  about: string;
  aboutHelp: string;
  email: string;
  check: string;
  contract: string;
  payment: (gestures: string, date: string, price: string) => string;
  next: string;
  back: string;
  confirm: string;
  received: (time: string) => string;
  mail: {
    sent: (email: string) => string;
    none: string;
    failed: string;
  };
  after: string;
};

/** The law gives the words of `title` and `confirm` (Code of Economic Law, VI.61/2). */
export const withdrawTexts: Record<Locale, WithdrawTexts> = {
  nl: {
    title: "Hier de overeenkomst herroepen",
    intro:
      "Sponsor je als consument? Dan mag je je bedenken tot 14 dagen na de dag van je betaling. Je hoeft niet te zeggen waarom.",
    about: "Welke gebaren of welke betaling?",
    aboutHelp:
      "Bijvoorbeeld de gebaren die je sponsort en de dag dat je betaalde.",
    email: "E-mailadres voor de bevestiging",
    check: "Klopt dit?",
    contract: "Overeenkomst",
    payment: (gestures, date, price) =>
      `Sponsoring van ${gestures}, betaald op ${date}, ${price}`,
    next: "Verder",
    back: "Terug",
    confirm: "Herroeping bevestigen",
    received: (time) => `We kregen je herroeping op ${time}.`,
    mail: {
      sent: (email) => `We mailden een bevestiging naar ${email}.`,
      none: "We sturen hiervoor geen e-mail. Maak een foto van deze pagina als bewijs. Je herroeping telt.",
      failed:
        "De bevestiging mailen lukte niet. Maak een foto van deze pagina, of mail naar info@smog.vlaanderen. Je herroeping telt.",
    },
    after:
      "We kijken ze na. Ben je consument en op tijd? Dan krijg je alles terug, binnen 14 dagen na je herroeping.",
  },
  en: {
    title: "Withdraw from the contract here",
    intro:
      "Do you sponsor as a consumer? Then you can change your mind until 14 days after the day you paid. You do not have to say why.",
    about: "Which gestures or which payment?",
    aboutHelp: "For example the gestures you sponsor and the day you paid.",
    email: "Email address for the confirmation",
    check: "Is this right?",
    contract: "Contract",
    payment: (gestures, date, price) =>
      `Sponsorship of ${gestures}, paid on ${date}, ${price}`,
    next: "Next",
    back: "Back",
    confirm: "Confirm withdrawal",
    received: (time) => `We received your withdrawal on ${time}.`,
    mail: {
      sent: (email) => `We emailed a confirmation to ${email}.`,
      none: "We do not send an email for this one. Take a picture of this page as proof. Your withdrawal counts.",
      failed:
        "We could not email the confirmation. Take a picture of this page, or email info@smog.vlaanderen. Your withdrawal counts.",
    },
    after:
      "We check it. Are you a consumer and in time? Then you get everything back, within 14 days after your withdrawal.",
  },
  fr: {
    title: "Renoncer au contrat ici",
    intro:
      "Vous parrainez comme consommateur ? Vous pouvez changer d'avis jusqu'à 14 jours après le jour de votre paiement. Vous n'avez pas à dire pourquoi.",
    about: "Quels gestes ou quel paiement ?",
    aboutHelp:
      "Par exemple les gestes que vous parrainez et le jour de votre paiement.",
    email: "Adresse e-mail pour la confirmation",
    check: "Est-ce correct ?",
    contract: "Contrat",
    payment: (gestures, date, price) =>
      `Parrainage de ${gestures}, payé le ${date}, ${price}`,
    next: "Continuer",
    back: "Retour",
    confirm: "Confirmer la rétractation",
    received: (time) => `Nous avons reçu votre rétractation le ${time}.`,
    mail: {
      sent: (email) => `Nous avons envoyé une confirmation à ${email}.`,
      none: "Nous n'envoyons pas d'e-mail pour celle-ci. Prenez une photo de cette page comme preuve. Votre rétractation compte.",
      failed:
        "La confirmation par e-mail n'a pas pu partir. Prenez une photo de cette page, ou écrivez à info@smog.vlaanderen. Votre rétractation compte.",
    },
    after:
      "Nous la vérifions. Vous êtes consommateur et dans les temps ? Nous vous remboursons alors tout, dans les 14 jours après votre rétractation.",
  },
};

export const useWithdrawTexts = () =>
  withdrawTexts[useLoaderData({ from: "__root__" }).locale];
