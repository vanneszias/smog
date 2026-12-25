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
  withdrawals: (total: number) => string;
  moreWithdrawals: string;
  wrote: string;
  inTime: (days: number) => string;
  tooLate: (days: number) => string;
  tooLateHelp: string;
  hasVat: (vat: string) => string;
  hasCompany: (name: string) => string;
  noVat: string;
  refundAll: (name: string) => string;
  refundAllHelp: string;
  refundAllSure: string;
  refundAllDone: string;
  noMatch: string;
  pickPayment: string;
  sameEmail: string;
  close: (name: string) => string;
  closeHelp: string;
  closeSure: string;
  closed: string;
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
    withdrawals: (total) => `Herroepingen (${total})`,
    moreWithdrawals:
      "Je ziet er 100. Handel er eerst een paar af, dan komen de andere.",
    wrote: "Schreef",
    inTime: (days) =>
      `Op tijd: ${days === 1 ? "1 dag" : `${days} dagen`} na de dag van betaling.`,
    tooLate: (days) => `Te laat: ${days} dagen na de dag van betaling.`,
    tooLateHelp:
      "Viel dag 14 in een weekend of op een feestdag? Dan telt de eerste werkdag erna ook nog.",
    hasVat: (vat) => `Met btw-nummer ${vat}, dus wellicht geen consument.`,
    hasCompany: (name) => `Zonder btw-nummer, maar met een bedrijf: ${name}.`,
    noVat: "Zonder btw-nummer of bedrijf.",
    refundAll: (name) => `Stop alles van ${name} en betaal alles terug`,
    refundAllHelp:
      "De naam verdwijnt meteen en de gebaren zijn weer vrij. Een verlenging die wacht, stopt ook. De betaling komt bij Terug te betalen. Betaal ze daar terug in Mollie, binnen 14 dagen na de herroeping. De sponsor krijgt geen e-mail.",
    refundAllSure: "Ja, stop en betaal terug",
    refundAllDone:
      "Alles is gestopt. Moet er nog geld terug, dan staat het bij Terug te betalen.",
    noMatch: "Verstuurd zonder onze link. Zoek eerst de betaling.",
    pickPayment: "Betaling",
    sameEmail: "Zelfde e-mailadres",
    close: (name) => `Sluit de herroeping van ${name} zonder terugbetaling`,
    closeHelp:
      "Bijvoorbeeld voor een bedrijf, of als het te laat is. Een sponsoring die loopt, loopt door. Mail zelf waarom, want dat doen wij niet.",
    closeSure: "Ja, dit is afgehandeld",
    closed: "Afgehandeld",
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
    withdrawals: (total) => `Withdrawals (${total})`,
    moreWithdrawals:
      "You see 100 of them. Handle some first, then the others come.",
    wrote: "Wrote",
    inTime: (days) =>
      `In time: ${days === 1 ? "1 day" : `${days} days`} after the day of payment.`,
    tooLate: (days) => `Too late: ${days} days after the day of payment.`,
    tooLateHelp:
      "Was day 14 in a weekend or on a holiday? Then the first working day after it still counts.",
    hasVat: (vat) => `With VAT number ${vat}, so probably not a consumer.`,
    hasCompany: (name) => `Without a VAT number, but with a company: ${name}.`,
    noVat: "Without a VAT number or company.",
    refundAll: (name) => `Stop everything of ${name} and refund all of it`,
    refundAllHelp:
      "The name goes away right now and the gestures are free again. A renewal that waits stops too. The payment moves to To refund. Refund it there in Mollie, within 14 days after the withdrawal. The sponsor gets no email.",
    refundAllSure: "Yes, stop and refund",
    refundAllDone:
      "Everything is stopped. Is there money to give back? Then it is under To refund.",
    noMatch: "Sent without our link. Find the payment first.",
    pickPayment: "Payment",
    sameEmail: "Same email address",
    close: (name) => `Close the withdrawal of ${name} without a refund`,
    closeHelp:
      "For example for a company, or when it is too late. A sponsorship that runs goes on. Email them why yourself, because we do not.",
    closeSure: "Yes, this is handled",
    closed: "Handled",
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
    withdrawals: (total) => `Rétractations (${total})`,
    moreWithdrawals:
      "Vous en voyez 100. Traitez-en d'abord quelques-unes, puis les autres viennent.",
    wrote: "A écrit",
    inTime: (days) =>
      `Dans les temps : ${days < 2 ? `${days} jour` : `${days} jours`} après le jour du paiement.`,
    tooLate: (days) => `Trop tard : ${days} jours après le jour du paiement.`,
    tooLateHelp:
      "Le jour 14 tombait un week-end ou un jour férié ? Le premier jour ouvrable suivant compte alors encore.",
    hasVat: (vat) =>
      `Avec le numéro de TVA ${vat}, donc sans doute pas un consommateur.`,
    hasCompany: (name) =>
      `Sans numéro de TVA, mais avec une entreprise : ${name}.`,
    noVat: "Sans numéro de TVA ni entreprise.",
    refundAll: (name) => `Arrêter tout de ${name} et tout rembourser`,
    refundAllHelp:
      "Le nom disparaît tout de suite et les gestes sont de nouveau libres. Une prolongation qui attend s'arrête aussi. Le paiement passe sous À rembourser. Remboursez-le là dans Mollie, dans les 14 jours après la rétractation. Le parrain ne reçoit pas d'e-mail.",
    refundAllSure: "Oui, arrêter et rembourser",
    refundAllDone:
      "Tout est arrêté. S'il reste de l'argent à rembourser, il se trouve sous À rembourser.",
    noMatch: "Envoyée sans notre lien. Cherchez d'abord le paiement.",
    pickPayment: "Paiement",
    sameEmail: "Même adresse e-mail",
    close: (name) => `Clôturer la rétractation de ${name} sans remboursement`,
    closeHelp:
      "Par exemple pour une entreprise, ou si c'est trop tard. Un parrainage en cours continue. Écrivez-leur vous-même pourquoi, car nous ne le faisons pas.",
    closeSure: "Oui, c'est traité",
    closed: "Traitée",
  },
};

export const useSponsorAdminTexts = () =>
  sponsorAdminTexts[useLoaderData({ from: "__root__" }).locale];
