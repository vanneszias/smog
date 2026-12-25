import { useLoaderData } from "@tanstack/react-router";
import type { payment } from "../../db/schema";
import type { Locale } from "../../locales";
import { maxGestures, maxSponsorName } from "./rules";

type Status = (typeof payment.$inferSelect)["status"];

type SponsorTexts = {
  title: string;
  intro: string;
  price: (gesture: string, logo: string) => string;
  noPayments: string;
  gestures: string;
  gesturesHelp: string;
  notFree: string;
  filter: string;
  picked: (n: number) => string;
  sponsorName: string;
  sponsorNameHelp: string;
  logo: string;
  logoHelp: string;
  contact: string;
  contactHelp: string;
  contactName: string;
  company: string;
  wantsInvoice: string;
  invoiceName: string;
  invoiceEmail: string;
  vatNumber: string;
  vatHelp: string;
  total: (money: string) => string;
  pay: string;
  changedMind: string;
  resultTitle: string;
  results: Record<Status, string>;
  renewed: string;
  renewTitle: string;
  renewIntro: (name: string) => string;
  renewUntil: (gesture: string, date: string) => string;
  renewSame: string;
  alreadyRenewed: string;
  oldLink: string;
  tooLate: string;
  payment: (n: number) => string; // Mollie shows these two, also on the bank statement
  renewalPayment: string;
};

export const sponsorTexts: Record<Locale, SponsorTexts> = {
  nl: {
    title: "Sponsor een gebaar",
    intro:
      "Je naam staat een jaar lang aan het einde van de video. Zo help je SMOG & Co.",
    price: (gesture, logo) =>
      `Een gebaar kost ${gesture} per jaar. Met je logo erbij is dat ${logo} per gebaar.`,
    noPayments:
      "Sponsoren kan nu even niet. Probeer het later opnieuw. Bedankt om aan ons te denken!",
    gestures: "Kies je gebaren",
    gesturesHelp: `Kies er 1 tot ${maxGestures}. Je ziet alleen gebaren die nog vrij zijn.`,
    notFree:
      "Dit gebaar heeft al een sponsor, of iemand is net aan het betalen. Kies gerust een ander.",
    filter: "Filter op naam",
    picked: (n) => (n === 1 ? "1 gebaar gekozen" : `${n} gebaren gekozen`),
    sponsorName: "Naam in de video",
    sponsorNameHelp: `Hoogstens ${maxSponsorName} tekens.`,
    logo: "Logo (mag je leeg laten)",
    logoHelp: "PNG, JPEG of WebP, tot 2 MB en 2000 pixels breed of hoog.",
    contact: "Jouw gegevens",
    contactHelp: "Alleen wij zien dit.",
    contactName: "Je naam",
    company: "Bedrijf (mag je leeg laten)",
    wantsInvoice: "Ik wil een factuur",
    invoiceName: "Naam op de factuur",
    invoiceEmail: "E-mailadres voor de factuur",
    vatNumber: "Btw-nummer",
    vatHelp: "Een Belgisch nummer, zoals BE 0123.456.749.",
    total: (money) => `Samen: ${money} voor een jaar`,
    pay: "Betalen",
    changedMind: "Al gesponsord en je bedacht?",
    resultTitle: "Je sponsoring",
    results: {
      open: "We wachten nog op je betaling. Deze pagina kijkt vanzelf opnieuw. Al betaald? Dan krijg je een e-mail zodra het rond is.",
      paid: "Bedankt! We kregen je betaling. We kijken je naam en je logo na, en mailen je zodra alles online staat.",
      failed: "De betaling ging niet door. Je gebaren zijn weer vrij.",
      refund_needed:
        "We kregen je betaling, maar we betalen je een deel of alles terug. In je e-mail lees je hoeveel.",
      refunded: "We betaalden je een deel of alles terug.",
    },
    renewed:
      "Bedankt! We kregen je betaling. Je sponsoring loopt een jaar langer door.",
    renewTitle: "Sponsoring verlengen",
    renewIntro: (name) =>
      `Verleng de sponsoring van ${name} met een jaar. Dat begint als dit jaar stopt.`,
    renewUntil: (gesture, date) => `${gesture}, nu tot ${date}`,
    renewSame:
      "Je naam en je logo blijven hetzelfde. Wil je iets veranderen? Mail ons dan.",
    alreadyRenewed: "Je hebt al verlengd. Bedankt!",
    oldLink: "Deze oude link werkt niet meer. Wil je verlengen? Mail ons dan.",
    tooLate:
      "Deze sponsoring is voorbij. Je kunt opnieuw gebaren kiezen die nog vrij zijn.",
    payment: (n) =>
      n === 1
        ? "SMOG & Co: 1 gebaar sponsoren"
        : `SMOG & Co: ${n} gebaren sponsoren`,
    renewalPayment: "SMOG & Co: sponsoring verlengen",
  },
  en: {
    title: "Sponsor a gesture",
    intro:
      "Your name is at the end of the video for a year. That way you help SMOG & Co.",
    price: (gesture, logo) =>
      `A gesture costs ${gesture} a year. With your logo it is ${logo} for each gesture.`,
    noPayments:
      "Sponsoring is not possible right now. Try again later. Thank you for thinking of us!",
    gestures: "Pick your gestures",
    gesturesHelp: `Pick 1 to ${maxGestures}. You only see gestures that are still free.`,
    notFree:
      "This gesture has a sponsor already, or someone is paying right now. Feel free to pick another one.",
    filter: "Filter by name",
    picked: (n) => (n === 1 ? "1 gesture picked" : `${n} gestures picked`),
    sponsorName: "Name in the video",
    sponsorNameHelp: `At most ${maxSponsorName} characters.`,
    logo: "Logo (you can leave it empty)",
    logoHelp: "PNG, JPEG or WebP, up to 2 MB and 2000 pixels wide or high.",
    contact: "Your details",
    contactHelp: "Only we see this.",
    contactName: "Your name",
    company: "Company (you can leave it empty)",
    wantsInvoice: "I want an invoice",
    invoiceName: "Name on the invoice",
    invoiceEmail: "Email address for the invoice",
    vatNumber: "VAT number",
    vatHelp: "A Belgian number, like BE 0123.456.749.",
    total: (money) => `Together: ${money} for a year`,
    pay: "Pay",
    changedMind: "Sponsored already and changed your mind?",
    resultTitle: "Your sponsorship",
    results: {
      open: "We are still waiting for your payment. This page looks again by itself. Paid already? Then you get an email as soon as it is done.",
      paid: "Thank you! We received your payment. We check your name and logo, and email you as soon as everything is online.",
      failed: "The payment did not go through. Your gestures are free again.",
      refund_needed:
        "We received your payment, but we give you some or all of it back. Your email says how much.",
      refunded: "We gave you some or all of your payment back.",
    },
    renewed:
      "Thank you! We received your payment. Your sponsorship goes on for another year.",
    renewTitle: "Renew your sponsorship",
    renewIntro: (name) =>
      `Renew the sponsorship of ${name} for a year. It starts when this year ends.`,
    renewUntil: (gesture, date) => `${gesture}, now until ${date}`,
    renewSame:
      "Your name and logo stay the same. Would you like to change something? Then email us.",
    alreadyRenewed: "You have renewed already. Thank you!",
    oldLink:
      "This old link no longer works. Do you want to renew? Send us an email.",
    tooLate:
      "This sponsorship is over. You can pick gestures again that are still free.",
    payment: (n) =>
      n === 1
        ? "SMOG & Co: sponsor 1 gesture"
        : `SMOG & Co: sponsor ${n} gestures`,
    renewalPayment: "SMOG & Co: renew a sponsorship",
  },
  fr: {
    title: "Parrainer un geste",
    intro:
      "Votre nom apparaît à la fin de la vidéo pendant un an. Vous aidez ainsi SMOG & Co.",
    price: (gesture, logo) =>
      `Un geste coûte ${gesture} par an. Avec votre logo, c'est ${logo} par geste.`,
    noPayments:
      "Le parrainage n'est pas possible pour le moment. Réessayez plus tard. Merci de penser à nous !",
    gestures: "Choisissez vos gestes",
    gesturesHelp: `Choisissez-en de 1 à ${maxGestures}. Vous voyez seulement les gestes encore libres.`,
    notFree:
      "Ce geste a déjà un parrain, ou quelqu'un est en train de payer. Choisissez-en un autre.",
    filter: "Filtrer par nom",
    picked: (n) => (n < 2 ? `${n} geste choisi` : `${n} gestes choisis`),
    sponsorName: "Nom dans la vidéo",
    sponsorNameHelp: `${maxSponsorName} caractères au maximum.`,
    logo: "Logo (facultatif)",
    logoHelp:
      "PNG, JPEG ou WebP, jusqu'à 2 Mo et 2000 pixels de large ou de haut.",
    contact: "Vos coordonnées",
    contactHelp: "Nous sommes les seuls à les voir.",
    contactName: "Votre nom",
    company: "Entreprise (facultatif)",
    wantsInvoice: "Je souhaite une facture",
    invoiceName: "Nom sur la facture",
    invoiceEmail: "Adresse e-mail pour la facture",
    vatNumber: "Numéro de TVA",
    vatHelp: "Un numéro belge, comme BE 0123.456.749.",
    total: (money) => `Total : ${money} pour un an`,
    pay: "Payer",
    changedMind: "Déjà parrain et vous avez changé d'avis ?",
    resultTitle: "Votre parrainage",
    results: {
      open: "Nous attendons encore votre paiement. Cette page vérifie toute seule. Déjà payé ? Vous recevrez un e-mail dès que c'est en ordre.",
      paid: "Merci ! Nous avons reçu votre paiement. Nous vérifions votre nom et votre logo, et nous vous écrivons dès que tout est en ligne.",
      failed: "Le paiement n'a pas abouti. Vos gestes sont de nouveau libres.",
      refund_needed:
        "Nous avons reçu votre paiement, mais nous vous en remboursons une partie ou la totalité. Votre e-mail indique le montant.",
      refunded:
        "Nous vous avons remboursé une partie ou la totalité du paiement.",
    },
    renewed:
      "Merci ! Nous avons reçu votre paiement. Votre parrainage continue un an de plus.",
    renewTitle: "Prolonger le parrainage",
    renewIntro: (name) =>
      `Prolongez le parrainage de ${name} d'un an. Cela commence quand cette année se termine.`,
    renewUntil: (gesture, date) => `${gesture}, actuellement jusqu'au ${date}`,
    renewSame:
      "Votre nom et votre logo restent les mêmes. Vous voulez changer quelque chose ? Envoyez-nous un e-mail.",
    alreadyRenewed: "Vous avez déjà prolongé. Merci !",
    oldLink:
      "Cet ancien lien ne fonctionne plus. Vous voulez prolonger ? Envoyez-nous un e-mail.",
    tooLate:
      "Ce parrainage est terminé. Vous pouvez choisir à nouveau des gestes encore libres.",
    payment: (n) =>
      n === 1
        ? "SMOG & Co : parrainer 1 geste"
        : `SMOG & Co : parrainer ${n} gestes`,
    renewalPayment: "SMOG & Co : prolonger un parrainage",
  },
};

export const useSponsorTexts = () =>
  sponsorTexts[useLoaderData({ from: "__root__" }).locale];
