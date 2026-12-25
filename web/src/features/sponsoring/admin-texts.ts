import { useLoaderData } from "@tanstack/react-router";
import type { payment, sponsorship } from "../../db/schema";
import type { Locale } from "../../locales";

type Row = typeof sponsorship.$inferSelect;

type SponsorAdminTexts = {
  toCheck: string;
  toRefund: string;
  others: string;
  none: string;
  status: Record<Row["status"], string>;
  endReason: Record<NonNullable<Row["endReason"]>, string>;
  waits: string;
  payment: Record<(typeof payment.$inferSelect)["status"], string>;
  noPayment: string;
  paid: string;
  byHand: string;
  chargedBack: (money: string) => string;
  refund: (money: string) => string;
  refundHelp: string;
  markRefunded: string;
  notPaid: string;
  markPaidHelp: string;
  markPaid: string;
  contact: string;
  invoice: string;
  period: (from: string, until: string) => string;
  noLogo: string;
  logoAlt: (name: string) => string;
  approve: (name: string) => string;
  reject: (name: string) => string;
  reason: string;
  rejectHelp: string;
  rejectSure: string;
  stop: (name: string) => string;
  stopHelp: string;
  stopSure: string;
  fix: (name: string) => string;
  newLogo: string;
  dropLogo: string;
};

/** Only for admins, so other visitors never load these. */
export const sponsorAdminTexts: Record<Locale, SponsorAdminTexts> = {
  nl: {
    toCheck: "Na te kijken",
    toRefund: "Terug te betalen",
    others: "Andere",
    none: "Niets te doen.",
    status: {
      unpaid: "nog niet betaald",
      review: "na te kijken",
      approved: "goedgekeurd",
      ended: "gestopt",
    },
    endReason: {
      expired: "jaar voorbij",
      unpaid: "niet betaald",
      rejected: "geweigerd",
      cancelled: "stopgezet",
    },
    waits: "verlenging, wacht op haar jaar",
    payment: {
      open: "wacht op betaling",
      paid: "betaald",
      failed: "niet doorgegaan",
      refund_needed: "terug te betalen",
      refunded: "terugbetaald",
    },
    noPayment: "Oude sponsoring, zonder betaling",
    paid: "Betaling",
    byHand: "door een beheerder op betaald gezet",
    chargedBack: (money) =>
      `De bank haalde ${money} terug. Dat telt al mee in wat je nog moet terugbetalen.`,
    refund: (money) => `Terug te betalen: ${money}`,
    refundHelp:
      "Betaal het terug in Mollie, dan is dit vanzelf in orde. Betaalde je op een andere manier terug, of blijft dit staan? Klik dan hier. Kijk in Mollie ook hoeveel er echt betaald is. Het kan meer zijn dan de prijs, als iemand te veel of twee keer betaalde.",
    markRefunded: "Dit is terugbetaald",
    notPaid: "Zelf op betaald zetten",
    markPaidHelp:
      "Alleen als het geld op een andere manier binnenkwam. Is er intussen een gebaar bezet? Dan moet je dat deel terugbetalen.",
    markPaid: "Ja, het is betaald",
    contact: "Contact",
    invoice: "Wil een factuur",
    period: (from, until) => `Van ${from} tot ${until}`,
    noLogo: "Geen logo",
    logoAlt: (name) => `Logo van ${name}`,
    approve: (name) => `Keur ${name} goed`,
    reject: (name) => `Weiger ${name}`,
    reason: "Waarom?",
    rejectHelp:
      "Dit geldt voor alle gebaren die je nog moest nakijken. De sponsor krijgt je uitleg per e-mail, en het geld terug.",
    rejectSure: "Ja, weiger",
    stop: (name) => `Stop de sponsoring van ${name}`,
    stopHelp:
      "De naam verdwijnt meteen en de gebaren zijn weer vrij. Het lopende jaar betalen we niet terug. Een verlenging die al betaald is wel. De sponsor krijgt geen e-mail.",
    stopSure: "Ja, stop",
    fix: (name) => `Verander naam of logo van ${name}`,
    newLogo: "Nieuw logo (PNG, JPEG of WebP, tot 2 MB en 2000 pixels)",
    dropLogo: "Haal het logo weg",
  },
  en: {
    toCheck: "To check",
    toRefund: "To refund",
    others: "Others",
    none: "Nothing to do.",
    status: {
      unpaid: "not paid yet",
      review: "to check",
      approved: "approved",
      ended: "ended",
    },
    endReason: {
      expired: "year is over",
      unpaid: "not paid",
      rejected: "rejected",
      cancelled: "stopped",
    },
    waits: "renewal, waits for its year",
    payment: {
      open: "waiting for payment",
      paid: "paid",
      failed: "did not go through",
      refund_needed: "to refund",
      refunded: "refunded",
    },
    noPayment: "Old sponsorship, without a payment",
    paid: "Payment",
    byHand: "marked as paid by an admin",
    chargedBack: (money) =>
      `The bank took ${money} back. What you still have to refund counts that already.`,
    refund: (money) => `To refund: ${money}`,
    refundHelp:
      "Refund it in Mollie, then this is done by itself. Did you refund it in another way, or does this stay here? Then click here. Also check in Mollie how much was really paid. It can be more than the price, when someone paid too much or twice.",
    markRefunded: "This is refunded",
    notPaid: "Mark as paid yourself",
    markPaidHelp:
      "Only when the money came in another way. Is a gesture taken in the meantime? Then you must refund that part.",
    markPaid: "Yes, it is paid",
    contact: "Contact",
    invoice: "Wants an invoice",
    period: (from, until) => `From ${from} until ${until}`,
    noLogo: "No logo",
    logoAlt: (name) => `Logo of ${name}`,
    approve: (name) => `Approve ${name}`,
    reject: (name) => `Reject ${name}`,
    reason: "Why?",
    rejectHelp:
      "This is for all gestures that you still had to check. The sponsor gets your reason by email, and the money back.",
    rejectSure: "Yes, reject",
    stop: (name) => `Stop the sponsorship of ${name}`,
    stopHelp:
      "The name goes away right now and the gestures are free again. We do not refund the running year. We do refund a renewal that is paid already. The sponsor gets no email.",
    stopSure: "Yes, stop",
    fix: (name) => `Change the name or logo of ${name}`,
    newLogo: "New logo (PNG, JPEG or WebP, up to 2 MB and 2000 pixels)",
    dropLogo: "Remove the logo",
  },
  fr: {
    toCheck: "À vérifier",
    toRefund: "À rembourser",
    others: "Autres",
    none: "Rien à faire.",
    status: {
      unpaid: "pas encore payé",
      review: "à vérifier",
      approved: "approuvé",
      ended: "terminé",
    },
    endReason: {
      expired: "année écoulée",
      unpaid: "non payé",
      rejected: "refusé",
      cancelled: "arrêté",
    },
    waits: "prolongation, attend son année",
    payment: {
      open: "en attente de paiement",
      paid: "payé",
      failed: "non abouti",
      refund_needed: "à rembourser",
      refunded: "remboursé",
    },
    noPayment: "Ancien parrainage, sans paiement",
    paid: "Paiement",
    byHand: "marqué comme payé par un administrateur",
    chargedBack: (money) =>
      `La banque a repris ${money}. Le montant à rembourser en tient déjà compte.`,
    refund: (money) => `À rembourser : ${money}`,
    refundHelp:
      "Remboursez dans Mollie, et c'est réglé tout seul. Vous avez remboursé autrement, ou ceci reste affiché ? Cliquez alors ici. Vérifiez aussi dans Mollie combien a vraiment été payé. Ce peut être plus que le prix, si quelqu'un a payé trop ou deux fois.",
    markRefunded: "C'est remboursé",
    notPaid: "Marquer vous-même comme payé",
    markPaidHelp:
      "Seulement si l'argent est arrivé autrement. Un geste est pris entre-temps ? Vous devez alors rembourser cette partie.",
    markPaid: "Oui, c'est payé",
    contact: "Contact",
    invoice: "Souhaite une facture",
    period: (from, until) => `Du ${from} au ${until}`,
    noLogo: "Pas de logo",
    logoAlt: (name) => `Logo de ${name}`,
    approve: (name) => `Approuver ${name}`,
    reject: (name) => `Refuser ${name}`,
    reason: "Pourquoi ?",
    rejectHelp:
      "Cela vaut pour tous les gestes encore à vérifier. Le parrain reçoit votre explication par e-mail, et son argent en retour.",
    rejectSure: "Oui, refuser",
    stop: (name) => `Arrêter le parrainage de ${name}`,
    stopHelp:
      "Le nom disparaît tout de suite et les gestes sont de nouveau libres. L'année en cours n'est pas remboursée. Une prolongation déjà payée l'est. Le parrain ne reçoit pas d'e-mail.",
    stopSure: "Oui, arrêter",
    fix: (name) => `Modifier le nom ou le logo de ${name}`,
    newLogo: "Nouveau logo (PNG, JPEG ou WebP, jusqu'à 2 Mo et 2000 pixels)",
    dropLogo: "Enlever le logo",
  },
};

export const useSponsorAdminTexts = () =>
  sponsorAdminTexts[useLoaderData({ from: "__root__" }).locale];
