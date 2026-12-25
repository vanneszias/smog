import type { Locale } from "../../locales";

/** The emails about sponsoring. Money and dates come in as text. */
type EmailTexts = {
  hello: (name: string) => string;
  thanks: string;
  receivedSubject: string;
  received: (gestures: string) => string;
  receivedNext: string;
  renewed: (gestures: string, from: string, until: string) => string;
  receivedRefund: (money: string) => string;
  liveSubject: string;
  live: (gestures: string, name: string, until: string) => string;
  liveNext: string;
  rejectedSubject: string;
  rejected: (gestures: string) => string;
  rejectedRefund: (money: string) => string;
  reminderSubject: (date: string) => string;
  reminder: (gestures: string, date: string) => string;
  reminderNext: string;
  checkSubject: (name: string) => string;
  check: (name: string, gestures: string, money: string) => string;
  contact: (name: string, email: string) => string;
  company: (name: string) => string;
  invoice: (name: string, email: string, vat: string) => string;
  invoiceSubject: (name: string) => string;
  makeInvoice: (name: string, gestures: string, money: string) => string;
  refundSubject: (money: string) => string;
  refund: (money: string, name: string) => string;
  refundHow: string;
  chargebackSubject: (name: string) => string;
  chargeback: (name: string, gestures: string, money: string) => string;
  mollieId: (id: string) => string;
  withdrawRight: string;
  withdrawHere: string;
  withdrawByMessage: string;
  withdrawMoney: string;
  withdrawnSubject: string;
  withdrawn: (time: string) => string;
  withdrawnContract: (about: string) => string;
  withdrawnPayment: (gestures: string, date: string, money: string) => string;
  withdrawnBy: (name: string, email: string) => string;
  withdrawnNext: string;
  withdrawnNotYou: string;
  withdrawalSubject: (name: string) => string;
  withdrawal: (name: string, email: string, time: string) => string;
  withdrawalContract: (about: string) => string;
  withdrawalHow: string;
};

export const emailTexts: Record<Locale, EmailTexts> = {
  nl: {
    hello: (name) => `Dag ${name},`,
    thanks: "Bedankt om SMOG te steunen!",
    receivedSubject: "We kregen je betaling voor SMOG & Co",
    received: (gestures) => `Bedankt om te sponsoren: ${gestures}.`,
    receivedNext:
      "We kijken je naam en je logo eerst na. Je krijgt een e-mail zodra alles online staat.",
    renewed: (gestures, from, until) =>
      `Je sponsoring van ${gestures} loopt een jaar langer door: van ${from} tot ${until}. Je naam en je logo blijven hetzelfde.`,
    receivedRefund: (money) =>
      `Een deel of alles van je betaling konden we niet gebruiken, bijvoorbeeld omdat een gebaar intussen bezet is. We betalen je ${money} terug.`,
    liveSubject: "Je sponsoring staat online",
    live: (gestures, name, until) =>
      `Je sponsort nu: ${gestures}. Aan het einde van de video staat ${name}, tot ${until}.`,
    liveNext:
      "30 dagen voor het einde sturen we je een e-mail. Dan kun je verlengen als je wilt.",
    rejectedSubject: "Je sponsoring gaat niet door",
    rejected: (gestures) =>
      `We kunnen je sponsoring van ${gestures} niet online zetten. Dit is waarom:`,
    rejectedRefund: (money) => `We betalen je ${money} terug.`,
    reminderSubject: (date) => `Je sponsoring stopt op ${date}`,
    reminder: (gestures, date) =>
      `Je sponsoring van ${gestures} loopt tot ${date}. Wil je nog een jaar sponsoren? Dat kan met deze link:`,
    reminderNext:
      "De link werkt tot die dag. Wil je niet verlengen? Dan hoef je niets te doen. Wil je een andere naam of een ander logo? Mail ons dan.",
    checkSubject: (name) => `Nieuwe sponsoring van ${name}`,
    check: (name, gestures, money) =>
      `${name} betaalde ${money} voor: ${gestures}. Kijk de naam en het logo na:`,
    contact: (name, email) => `Contact: ${name}, ${email}`,
    company: (name) => `Bedrijf: ${name}`,
    invoice: (name, email, vat) => `Wil een factuur: ${name}, ${email}, ${vat}`,
    invoiceSubject: (name) => `Factuur nodig voor ${name}`,
    makeInvoice: (name, gestures, money) =>
      `${name} betaalde ${money} om een jaar te verlengen: ${gestures}. Je hoeft niets na te kijken, maar maak wel een factuur.`,
    refundSubject: (money) => `Terugbetaling nodig: ${money}`,
    refund: (money, name) =>
      `Betaal ${money} terug aan ${name}. Doe je dat in Mollie, dan is het vanzelf in orde. Betaal je op een andere manier terug? Zet het dan op terugbetaald in het beheer:`,
    refundHow:
      "Kijk eerst in Mollie hoeveel er echt betaald is, en of er al iets terug is. Het kan meer zijn dan de prijs, als iemand te veel of twee keer betaalde.",
    chargebackSubject: (name) => `De bank haalde geld terug: ${name}`,
    chargeback: (name, gestures, money) =>
      `De bank van ${name} haalde ${money} terug van de betaling voor: ${gestures}. De sponsoring is niet veranderd. Beslis zelf wat je doet:`,
    mollieId: (id) => `Betaling in Mollie: ${id}`,
    withdrawRight:
      "Je bedenken: sponsor je als consument, dus niet voor je werk of je bedrijf? Dan mag je je overeenkomst herroepen tot 14 dagen na de dag van je betaling. Je hoeft niet te zeggen waarom.",
    withdrawHere: "Hier de overeenkomst herroepen:",
    withdrawByMessage:
      "Of stuur ons voor die tijd voorbij is een duidelijk bericht: SMOG & CO vzw, Arthur Goemaerelei 66, 2018 Antwerpen, België, info@smog.vlaanderen. Een voorbeeld staat in onze voorwaarden. Je mag het overnemen, maar het hoeft niet:",
    withdrawMoney:
      "Je krijgt alles terug, ook als je naam al online staat. Dat doen we binnen 14 dagen na je bericht, op dezelfde manier als je betaalde. Het kost je niets. Gebruik je de link, dan mailen we je meteen een bewijs.",
    withdrawnSubject: "We kregen je herroeping",
    withdrawn: (time) =>
      `We kregen je herroeping op ${time}. Deze e-mail is je bewijs.`,
    withdrawnContract: (about) => `Je herroept je overeenkomst voor: ${about}`,
    withdrawnPayment: (gestures, date, money) =>
      `sponsoring van ${gestures}, betaald op ${date}, ${money}`,
    withdrawnBy: (name, email) => `Naam: ${name}. E-mailadres: ${email}.`,
    withdrawnNext:
      "We kijken dit nu na. Sponsor je als consument en ben je op tijd? Dan stoppen we je sponsoring en krijg je alles terug, binnen 14 dagen na je herroeping. Klopt er iets niet, dan mailen we je.",
    withdrawnNotYou:
      "Heb jij dit niet gestuurd? Mail dan naar info@smog.vlaanderen.",
    withdrawalSubject: (name) => `Herroeping van ${name}`,
    withdrawal: (name, email, time) =>
      `${name}, ${email}, stuurde een herroeping op ${time}.`,
    withdrawalContract: (about) => `Het gaat over: ${about}`,
    withdrawalHow:
      "Is het een consument en is het op tijd? Dan moet al het geld binnen 14 dagen terug zijn. Kijk het na:",
  },
  en: {
    hello: (name) => `Hello ${name},`,
    thanks: "Thank you for supporting SMOG!",
    receivedSubject: "We received your payment for SMOG & Co",
    received: (gestures) => `Thank you for sponsoring: ${gestures}.`,
    receivedNext:
      "We check your name and logo first. You get an email as soon as everything is online.",
    renewed: (gestures, from, until) =>
      `Your sponsorship of ${gestures} goes on for another year: from ${from} until ${until}. Your name and logo stay the same.`,
    receivedRefund: (money) =>
      `We could not use some or all of your payment, for example because a gesture is taken in the meantime. We give you ${money} back.`,
    liveSubject: "Your sponsorship is online",
    live: (gestures, name, until) =>
      `You now sponsor: ${gestures}. The end of the video shows ${name}, until ${until}.`,
    liveNext:
      "We send you an email 30 days before the end. Then you can renew if you like.",
    rejectedSubject: "Your sponsorship does not go ahead",
    rejected: (gestures) =>
      `We cannot put your sponsorship of ${gestures} online. This is why:`,
    rejectedRefund: (money) => `We give you ${money} back.`,
    reminderSubject: (date) => `Your sponsorship ends on ${date}`,
    reminder: (gestures, date) =>
      `Your sponsorship of ${gestures} runs until ${date}. Would you like to sponsor for another year? You can with this link:`,
    reminderNext:
      "The link works until that day. Do you not want to renew? Then you do not have to do anything. Would you like another name or logo? Then email us.",
    checkSubject: (name) => `New sponsorship from ${name}`,
    check: (name, gestures, money) =>
      `${name} paid ${money} for: ${gestures}. Check the name and the logo:`,
    contact: (name, email) => `Contact: ${name}, ${email}`,
    company: (name) => `Company: ${name}`,
    invoice: (name, email, vat) =>
      `Wants an invoice: ${name}, ${email}, ${vat}`,
    invoiceSubject: (name) => `Invoice needed for ${name}`,
    makeInvoice: (name, gestures, money) =>
      `${name} paid ${money} to renew for a year: ${gestures}. There is nothing to check, but please make an invoice.`,
    refundSubject: (money) => `Refund needed: ${money}`,
    refund: (money, name) =>
      `Give ${money} back to ${name}. Do it in Mollie, then it is done by itself. Do you refund it in another way? Then mark it as refunded in the admin:`,
    refundHow:
      "First check in Mollie how much was really paid, and if some of it is already back. It can be more than the price, when someone paid too much or twice.",
    chargebackSubject: (name) => `The bank took money back: ${name}`,
    chargeback: (name, gestures, money) =>
      `The bank of ${name} took back ${money} of the payment for: ${gestures}. The sponsorship has not changed. You decide what to do:`,
    mollieId: (id) => `Payment in Mollie: ${id}`,
    withdrawRight:
      "Changing your mind: do you sponsor as a consumer, so not for your work or your company? Then you can withdraw from your contract until 14 days after the day you paid. You do not have to say why.",
    withdrawHere: "Withdraw from the contract here:",
    withdrawByMessage:
      "Or send us a clear message before that time is over: SMOG & CO vzw, Arthur Goemaerelei 66, 2018 Antwerp, Belgium, info@smog.vlaanderen. There is an example in our terms. You may copy it, but you do not have to:",
    withdrawMoney:
      "You get everything back, also when your name is online already. We do that within 14 days after your message, in the same way as you paid. It costs you nothing. If you use the link, we email you a proof at once.",
    withdrawnSubject: "We received your withdrawal",
    withdrawn: (time) =>
      `We received your withdrawal on ${time}. This email is your proof.`,
    withdrawnContract: (about) =>
      `You withdraw from your contract for: ${about}`,
    withdrawnPayment: (gestures, date, money) =>
      `sponsorship of ${gestures}, paid on ${date}, ${money}`,
    withdrawnBy: (name, email) => `Name: ${name}. Email address: ${email}.`,
    withdrawnNext:
      "We check this now. Do you sponsor as a consumer and are you in time? Then we stop your sponsorship and you get everything back, within 14 days after your withdrawal. Is something not right? Then we email you.",
    withdrawnNotYou: "Did you not send this? Then email info@smog.vlaanderen.",
    withdrawalSubject: (name) => `Withdrawal from ${name}`,
    withdrawal: (name, email, time) =>
      `${name}, ${email}, sent a withdrawal on ${time}.`,
    withdrawalContract: (about) => `It is about: ${about}`,
    withdrawalHow:
      "Is it a consumer, and is it in time? Then all the money must be back within 14 days. Check it:",
  },
  fr: {
    hello: (name) => `Bonjour ${name},`,
    thanks: "Merci de soutenir SMOG !",
    receivedSubject: "Nous avons reçu votre paiement pour SMOG & Co",
    received: (gestures) => `Merci de parrainer : ${gestures}.`,
    receivedNext:
      "Nous vérifions d'abord votre nom et votre logo. Vous recevez un e-mail dès que tout est en ligne.",
    renewed: (gestures, from, until) =>
      `Votre parrainage de ${gestures} continue un an de plus : du ${from} au ${until}. Votre nom et votre logo restent les mêmes.`,
    receivedRefund: (money) =>
      `Nous n'avons pas pu utiliser une partie ou la totalité de votre paiement, par exemple parce qu'un geste est pris entre-temps. Nous vous remboursons ${money}.`,
    liveSubject: "Votre parrainage est en ligne",
    live: (gestures, name, until) =>
      `Vous parrainez maintenant : ${gestures}. La fin de la vidéo affiche ${name}, jusqu'au ${until}.`,
    liveNext:
      "Nous vous envoyons un e-mail 30 jours avant la fin. Vous pourrez alors prolonger si vous le souhaitez.",
    rejectedSubject: "Votre parrainage n'est pas accepté",
    rejected: (gestures) =>
      `Nous ne pouvons pas mettre en ligne votre parrainage de ${gestures}. Voici pourquoi :`,
    rejectedRefund: (money) => `Nous vous remboursons ${money}.`,
    reminderSubject: (date) => `Votre parrainage se termine le ${date}`,
    reminder: (gestures, date) =>
      `Votre parrainage de ${gestures} court jusqu'au ${date}. Voulez-vous parrainer un an de plus ? C'est possible avec ce lien :`,
    reminderNext:
      "Le lien fonctionne jusqu'à ce jour. Vous ne voulez pas prolonger ? Vous n'avez rien à faire. Vous voulez un autre nom ou un autre logo ? Envoyez-nous un e-mail.",
    checkSubject: (name) => `Nouveau parrainage de ${name}`,
    check: (name, gestures, money) =>
      `${name} a payé ${money} pour : ${gestures}. Vérifiez le nom et le logo :`,
    contact: (name, email) => `Contact : ${name}, ${email}`,
    company: (name) => `Entreprise : ${name}`,
    invoice: (name, email, vat) =>
      `Souhaite une facture : ${name}, ${email}, ${vat}`,
    invoiceSubject: (name) => `Facture nécessaire pour ${name}`,
    makeInvoice: (name, gestures, money) =>
      `${name} a payé ${money} pour prolonger d'un an : ${gestures}. Il n'y a rien à vérifier, mais préparez une facture.`,
    refundSubject: (money) => `Remboursement nécessaire : ${money}`,
    refund: (money, name) =>
      `Remboursez ${money} à ${name}. Faites-le dans Mollie, et c'est réglé tout seul. Vous remboursez autrement ? Marquez alors le paiement comme remboursé dans l'administration :`,
    refundHow:
      "Vérifiez d'abord dans Mollie combien a vraiment été payé, et si une partie est déjà remboursée. Ce peut être plus que le prix, si quelqu'un a payé trop ou deux fois.",
    chargebackSubject: (name) => `La banque a repris de l'argent : ${name}`,
    chargeback: (name, gestures, money) =>
      `La banque de ${name} a repris ${money} du paiement pour : ${gestures}. Le parrainage n'a pas changé. À vous de décider :`,
    mollieId: (id) => `Paiement dans Mollie : ${id}`,
    withdrawRight:
      "Changer d'avis : vous parrainez comme consommateur, donc pas pour votre travail ou votre entreprise ? Vous pouvez alors renoncer à votre contrat jusqu'à 14 jours après le jour de votre paiement. Vous n'avez pas à dire pourquoi.",
    withdrawHere: "Renoncer au contrat ici :",
    withdrawByMessage:
      "Ou envoyez-nous un message clair avant la fin de ce délai : SMOG & CO vzw, Arthur Goemaerelei 66, 2018 Anvers, Belgique, info@smog.vlaanderen. Il y a un exemple dans nos conditions. Vous pouvez le copier, mais ce n'est pas obligatoire :",
    withdrawMoney:
      "Nous vous remboursons tout, même si votre nom est déjà en ligne. Nous le faisons dans les 14 jours après votre message, de la même façon que vous avez payé. Cela ne vous coûte rien. Si vous utilisez le lien, nous vous envoyons tout de suite une preuve par e-mail.",
    withdrawnSubject: "Nous avons reçu votre rétractation",
    withdrawn: (time) =>
      `Nous avons reçu votre rétractation le ${time}. Cet e-mail est votre preuve.`,
    withdrawnContract: (about) =>
      `Vous renoncez à votre contrat pour : ${about}`,
    withdrawnPayment: (gestures, date, money) =>
      `parrainage de ${gestures}, payé le ${date}, ${money}`,
    withdrawnBy: (name, email) => `Nom : ${name}. Adresse e-mail : ${email}.`,
    withdrawnNext:
      "Nous vérifions maintenant. Vous parrainez comme consommateur et vous êtes dans les temps ? Nous arrêtons alors votre parrainage et nous vous remboursons tout, dans les 14 jours après votre rétractation. Si quelque chose ne va pas, nous vous écrivons.",
    withdrawnNotYou:
      "Ce n'est pas vous qui avez envoyé ceci ? Écrivez alors à info@smog.vlaanderen.",
    withdrawalSubject: (name) => `Rétractation de ${name}`,
    withdrawal: (name, email, time) =>
      `${name}, ${email}, a envoyé une rétractation le ${time}.`,
    withdrawalContract: (about) => `Il s'agit de : ${about}`,
    withdrawalHow:
      "C'est un consommateur, et dans les temps ? Tout l'argent doit alors être remboursé dans les 14 jours. Vérifiez :",
  },
};
