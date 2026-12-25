import { useLoaderData } from "@tanstack/react-router";
import type { Provider, SignInError } from "./features/account/rules";
import type { RefusedCode } from "./features/refused";
import type { Locale } from "./locales";

/** Every text on the site. TypeScript complains when a language misses one. */
export const texts: Record<Locale, Texts> = {
  nl: {
    language: "Nederlands",
    chooseLanguage: "Taal",
    title: "SMOG-gebaren",
    intro: "SMOG staat voor Spreken Met Ondersteuning van Gebaren.",
    allGestures: "Alle gebaren",
    notFound: "Niet gevonden",
    notFoundHelp: "Deze pagina bestaat niet.",
    searchLabel: "Zoek een gebaar",
    search: "Zoeken",
    category: "Categorie",
    allCategories: "Alle categorieën",
    count: (n) => (n === 1 ? "1 gebaar" : `${n} gebaren`),
    nothing:
      "Geen gebaren gevonden. Probeer een ander woord of een andere categorie.",
    video: (name) => `Video van het gebaar ${name}`,
    keywords: "Trefwoorden",
    categories: "Categorieën",
    share: "Gebaar delen",
    copied: "Link gekopieerd",
    copyFailed: "Kopiëren lukte niet. De link is",
    qr: "QR-code",
    qrAlt: (name) => `QR-code voor het gebaar ${name}`,
    courseTip:
      "Deze video's ondersteunen wat je in een SMOG-cursus of initiatie leert. Ze vervangen die niet.",
    courseLink: "Bekijk het cursusaanbod",
    sponsoredBy: "Mogelijk gemaakt door",
    sponsorThis: "Sponsor dit gebaar",
    menu: "Menu",
    gestures: "Gebaren",
    signIn: "Inloggen",
    continueWith: {
      google: "Doorgaan met Google",
      apple: "Doorgaan met Apple",
    },
    signInErrors: {
      cancelled: "Je bent niet ingelogd, want je stopte halverwege.",
      failed: "Inloggen lukte niet. Probeer het opnieuw, of vraag een code.",
      no_email:
        "Google of Apple kon je e-mailadres niet bevestigen. Vraag hier een code.",
    },
    signOut: "Uitloggen",
    email: "E-mailadres",
    signInIntro:
      "We mailen je een code. Heb je nog geen account? Dan maken we er een.",
    sendCode: "Stuur me een code",
    codeSent: (email) =>
      `We stuurden een code naar ${email}. Hij werkt 5 minuten.`,
    code: "Code van 6 cijfers",
    otherEmail: "Nieuwe code of ander e-mailadres",
    codeSubject: (code) => `${code} is je code voor SMOG & Co`,
    codeIntro: "Met deze code log je in:",
    codeHelp:
      "De code werkt 5 minuten. Geef hem aan niemand. Heb je dit niet gevraagd? Dan hoef je niets te doen.",
    account: "Account",
    name: "Naam",
    save: "Bewaren",
    saved: "Bewaard",
    deleteAccount: "Account verwijderen",
    deleteAccountHelp:
      "Je account, favorieten en lijsten verdwijnen voor altijd. Links naar je lijsten werken niet meer.",
    deleteAccountSure: "Ja, verwijder mijn account",
    favorites: "Favorieten",
    noFavorites: "Je hebt nog geen favorieten. Open een gebaar en bewaar het.",
    guestFavorites:
      "Je favorieten staan nu alleen in deze browser. Log in om ze op al je toestellen te bewaren.",
    addFavorite: "Bewaar als favoriet",
    removeFavorite: "Verwijder uit favorieten",
    myLists: "Mijn lijsten",
    noLists: "Je hebt nog geen lijsten.",
    newList: "Nieuwe lijst",
    createList: "Lijst maken",
    notes: "Notities",
    editList: "Naam en notities",
    emptyList: "Deze lijst is nog leeg.",
    addToList: "Zet in een lijst",
    addGesture: "Gebaar toevoegen",
    add: "Toevoegen",
    added: (name) => `Toegevoegd aan ${name}`,
    remove: (name) => `Verwijder ${name}`,
    removed: (name) => `${name} is verwijderd`,
    moveUp: (name) => `${name} omhoog`,
    moveDown: (name) => `${name} omlaag`,
    moved: (name, place) => `${name} staat nu op plaats ${place}`,
    shareList: "Lijst delen",
    shareListHelp:
      "Iedereen met de link kan de lijst bekijken, maar niet veranderen.",
    makeLink: "Maak een link",
    link: "Link",
    copyLink: "Link kopiëren",
    stopSharing: "Stop met delen",
    deleteList: "Lijst verwijderen",
    deleteListHelp:
      "De lijst verdwijnt voor altijd. De gebaren blijven bestaan.",
    deleteListSure: "Ja, verwijder deze lijst",
    failed: "Dat lukte niet. Probeer het opnieuw.",
    refused: {
      signed_out: "Log eerst in.",
      wrong_code: "Deze code werkt niet. Kijk hem na of vraag een nieuwe.",
      too_many: "Te veel pogingen. Wacht 10 minuten.",
      not_found: "Dit bestaat niet meer.",
      too_many_lists: "Je kunt 100 lijsten hebben. Verwijder er eerst een.",
      list_full: "Deze lijst is vol. Er passen 500 gebaren in.",
      list_changed: "De lijst is intussen veranderd. Probeer het opnieuw.",
      last_admin:
        "Je bent de laatste beheerder. Maak eerst iemand anders beheerder.",
      not_allowed: "Dit mag alleen een leerkracht of beheerder.",
      changed: "Iemand anders veranderde dit intussen. Laad de pagina opnieuw.",
      no_video: "Voeg eerst een video toe.",
      no_name: "Geef de vertaling ook een naam.",
      bad_video:
        "Kies een video van hoogstens 100 MB en 60 seconden, als MP4 of MOV.",
      video_failed:
        "We kunnen deze video niet omzetten. Exporteer hem als MP4 met H.264 en probeer opnieuw.",
      bad_drawing: "Kies een PNG of JPEG tot 512 KB en 1200 pixels.",
      pdf_too_big:
        "Deze les is te groot voor een PDF. Er passen 150 gebaren en 15 MB tekeningen in.",
      was_sponsored:
        "Dit gebaar had ooit een sponsor, dus het blijft bewaard. Zet het op niet gepubliceerd als niemand het mag zien.",
      not_published:
        "Een van de gebaren is niet gepubliceerd. Publiceer het eerst.",
      no_payments: "Sponsoren kan nu even niet. Probeer het later opnieuw.",
      bad_form:
        "Kijk het formulier na. Er klopt iets niet of er ontbreekt iets.",
      bad_vat: "Dit btw-nummer klopt niet. Kijk de 10 cijfers na.",
      bad_logo:
        "Kies een PNG, JPEG of WebP tot 2 MB en 2000 pixels breed of hoog.",
      too_many_checkouts:
        "Er zijn vandaag te veel sponsoringen gestart. Probeer het morgen opnieuw.",
      no_links:
        "Laat links weg, zoals www. of https://. Schrijf alleen je naam en welke gebaren.",
      look_in_mollie:
        "Dit komt uit de oude app, dus hier valt niets terug te betalen. Kijk in Mollie wat er al terug is en betaal daar de rest terug. Sluit de herroeping dan zelf.",
      ask_mollie_later:
        "Mollie antwoordt nu niet, dus we weten niet wat daar al terugbetaald is. Er is niets veranderd. Probeer het later opnieuw.",
      too_many_withdrawals:
        "Dit formulier werd vandaag te vaak verstuurd. Mail je herroeping naar info@smog.vlaanderen, dat telt ook.",
      gesture_taken:
        "Iemand was net iets sneller bij een van je gebaren. Laad de pagina opnieuw en kies een ander.",
      not_ready: "Dit is nog niet klaar. Probeer het later opnieuw.",
      payment_failed: "Betalen lukt nu niet. Probeer het later opnieuw.",
      renewal_waits:
        "Er loopt al een betaling om te verlengen. Probeer het over een dag opnieuw.",
    },
  },
  en: {
    language: "English",
    chooseLanguage: "Language",
    title: "SMOG gestures",
    intro:
      "SMOG stands for Spreken Met Ondersteuning van Gebaren: speaking with the support of gestures.",
    allGestures: "All gestures",
    notFound: "Not found",
    notFoundHelp: "This page does not exist.",
    searchLabel: "Search for a gesture",
    search: "Search",
    category: "Category",
    allCategories: "All categories",
    count: (n) => (n === 1 ? "1 gesture" : `${n} gestures`),
    nothing: "No gestures found. Try another word or another category.",
    video: (name) => `Video of the gesture ${name}`,
    keywords: "Keywords",
    categories: "Categories",
    share: "Share gesture",
    copied: "Link copied",
    copyFailed: "Copying did not work. The link is",
    qr: "QR code",
    qrAlt: (name) => `QR code for the gesture ${name}`,
    courseTip:
      "These videos support what you learn in a SMOG course or introductory session. They do not replace it.",
    courseLink: "Find a course",
    sponsoredBy: "Made possible by",
    sponsorThis: "Sponsor this gesture",
    menu: "Menu",
    gestures: "Gestures",
    signIn: "Sign in",
    continueWith: {
      google: "Continue with Google",
      apple: "Continue with Apple",
    },
    signInErrors: {
      cancelled: "You are not signed in, because you stopped halfway.",
      failed: "Signing in did not work. Try again, or ask for a code.",
      no_email:
        "Google or Apple could not confirm your email address. Ask for a code here.",
    },
    signOut: "Sign out",
    email: "Email address",
    signInIntro: "We email you a code. No account yet? Then we make one.",
    sendCode: "Send me a code",
    codeSent: (email) => `We sent a code to ${email}. It works for 5 minutes.`,
    code: "6-digit code",
    otherEmail: "New code or other email address",
    codeSubject: (code) => `${code} is your code for SMOG & Co`,
    codeIntro: "Sign in with this code:",
    codeHelp:
      "The code works for 5 minutes. Do not give it to anyone. Did you not ask for this? Then you can ignore this email.",
    account: "Account",
    name: "Name",
    save: "Save",
    saved: "Saved",
    deleteAccount: "Delete account",
    deleteAccountHelp:
      "Your account, favorites and lists are gone for good. Links to your lists stop working.",
    deleteAccountSure: "Yes, delete my account",
    favorites: "Favorites",
    noFavorites: "You have no favorites yet. Open a gesture and save it.",
    guestFavorites:
      "Your favorites are only in this browser now. Sign in to keep them on all your devices.",
    addFavorite: "Add to favorites",
    removeFavorite: "Remove from favorites",
    myLists: "My lists",
    noLists: "You have no lists yet.",
    newList: "New list",
    createList: "Make list",
    notes: "Notes",
    editList: "Name and notes",
    emptyList: "This list is still empty.",
    addToList: "Add to a list",
    addGesture: "Add a gesture",
    add: "Add",
    added: (name) => `Added to ${name}`,
    remove: (name) => `Remove ${name}`,
    removed: (name) => `${name} is removed`,
    moveUp: (name) => `Move ${name} up`,
    moveDown: (name) => `Move ${name} down`,
    moved: (name, place) => `${name} is now number ${place}`,
    shareList: "Share list",
    shareListHelp: "Anyone with the link can see the list, but not change it.",
    makeLink: "Make a link",
    link: "Link",
    copyLink: "Copy link",
    stopSharing: "Stop sharing",
    deleteList: "Delete list",
    deleteListHelp: "The list is gone for good. The gestures stay.",
    deleteListSure: "Yes, delete this list",
    failed: "That did not work. Try again.",
    refused: {
      signed_out: "Sign in first.",
      wrong_code: "This code does not work. Check it or ask for a new one.",
      too_many: "Too many tries. Wait 10 minutes.",
      not_found: "This no longer exists.",
      too_many_lists: "You can have 100 lists. Delete one first.",
      list_full: "This list is full. It holds 500 gestures.",
      list_changed: "The list has changed in the meantime. Try again.",
      last_admin: "You are the last admin. Make someone else an admin first.",
      not_allowed: "Only a teacher or an admin can do this.",
      changed:
        "Someone else changed this in the meantime. Load the page again.",
      no_video: "Add a video first.",
      no_name: "Give the translation a name too.",
      bad_video:
        "Pick a video of at most 100 MB and 60 seconds, as MP4 or MOV.",
      video_failed:
        "We cannot convert this video. Export it as MP4 with H.264 and try again.",
      bad_drawing: "Pick a PNG or JPEG up to 512 KB and 1200 pixels.",
      pdf_too_big:
        "This lesson is too big for a PDF. It can hold 150 gestures and 15 MB of drawings.",
      was_sponsored:
        "This gesture had a sponsor, so we keep it. Make it not published when nobody may see it.",
      not_published: "One of the gestures is not published. Publish it first.",
      no_payments: "Sponsoring is not possible right now. Try again later.",
      bad_form: "Check the form. Something is wrong or missing.",
      bad_vat: "This VAT number is not right. Check the 10 digits.",
      bad_logo:
        "Pick a PNG, JPEG or WebP up to 2 MB and 2000 pixels wide or high.",
      too_many_checkouts:
        "Too many sponsorships were started today. Try again tomorrow.",
      no_links:
        "Leave out links, like www. or https://. Only write your name and which gestures.",
      look_in_mollie:
        "This came from the old app, so there is nothing we can mark to refund here. Look in Mollie what went back already and refund the rest there. Then close the withdrawal yourself.",
      ask_mollie_later:
        "Mollie does not answer right now, so we do not know what was refunded there already. Nothing has changed. Try again later.",
      too_many_withdrawals:
        "This form was sent too often today. Email your withdrawal to info@smog.vlaanderen, that counts too.",
      gesture_taken:
        "Someone was just ahead of you for one of your gestures. Load the page again and pick another.",
      not_ready: "This is not ready yet. Try again later.",
      payment_failed: "Paying does not work right now. Try again later.",
      renewal_waits: "A payment to renew is still open. Try again in a day.",
    },
  },
  fr: {
    language: "Français",
    chooseLanguage: "Langue",
    title: "Gestes SMOG",
    intro:
      "SMOG signifie Spreken Met Ondersteuning van Gebaren : parler avec le soutien de gestes.",
    allGestures: "Tous les gestes",
    notFound: "Page introuvable",
    notFoundHelp: "Cette page n'existe pas.",
    searchLabel: "Rechercher un geste",
    search: "Rechercher",
    category: "Catégorie",
    allCategories: "Toutes les catégories",
    count: (n) => (n < 2 ? `${n} geste` : `${n} gestes`),
    nothing: "Aucun geste trouvé. Essayez un autre mot ou une autre catégorie.",
    video: (name) => `Vidéo du geste ${name}`,
    keywords: "Mots-clés",
    categories: "Catégories",
    share: "Partager le geste",
    copied: "Lien copié",
    copyFailed: "La copie n'a pas fonctionné. Le lien est",
    qr: "Code QR",
    qrAlt: (name) => `Code QR pour le geste ${name}`,
    courseTip:
      "Ces vidéos accompagnent ce que vous apprenez dans un cours ou une initiation SMOG. Elles ne les remplacent pas.",
    courseLink: "Trouver un cours",
    sponsoredBy: "Rendu possible grâce à",
    sponsorThis: "Parrainer ce geste",
    menu: "Menu",
    gestures: "Gestes",
    signIn: "Se connecter",
    continueWith: {
      google: "Continuer avec Google",
      apple: "Continuer avec Apple",
    },
    signInErrors: {
      cancelled:
        "Vous n'êtes pas connecté, car vous vous êtes arrêté en chemin.",
      failed: "La connexion a échoué. Réessayez ou demandez un code.",
      no_email:
        "Google ou Apple n'a pas pu confirmer votre adresse e-mail. Demandez un code ici.",
    },
    signOut: "Se déconnecter",
    email: "Adresse e-mail",
    signInIntro:
      "Nous vous envoyons un code par e-mail. Pas encore de compte ? Nous en créons un.",
    sendCode: "Envoyez-moi un code",
    codeSent: (email) =>
      `Nous avons envoyé un code à ${email}. Il est valable 5 minutes.`,
    code: "Code à 6 chiffres",
    otherEmail: "Nouveau code ou autre adresse e-mail",
    codeSubject: (code) => `${code} est votre code pour SMOG & Co`,
    codeIntro: "Connectez-vous avec ce code :",
    codeHelp:
      "Le code est valable 5 minutes. Ne le donnez à personne. Vous n'avez rien demandé ? Ignorez cet e-mail.",
    account: "Compte",
    name: "Nom",
    save: "Enregistrer",
    saved: "Enregistré",
    deleteAccount: "Supprimer le compte",
    deleteAccountHelp:
      "Votre compte, vos favoris et vos listes disparaissent pour toujours. Les liens vers vos listes ne fonctionnent plus.",
    deleteAccountSure: "Oui, supprimer mon compte",
    favorites: "Favoris",
    noFavorites:
      "Vous n'avez pas encore de favoris. Ouvrez un geste et enregistrez-le.",
    guestFavorites:
      "Vos favoris sont seulement dans ce navigateur. Connectez-vous pour les garder sur tous vos appareils.",
    addFavorite: "Ajouter aux favoris",
    removeFavorite: "Retirer des favoris",
    myLists: "Mes listes",
    noLists: "Vous n'avez pas encore de listes.",
    newList: "Nouvelle liste",
    createList: "Créer la liste",
    notes: "Notes",
    editList: "Nom et notes",
    emptyList: "Cette liste est encore vide.",
    addToList: "Ajouter à une liste",
    addGesture: "Ajouter un geste",
    add: "Ajouter",
    added: (name) => `Ajouté à ${name}`,
    remove: (name) => `Retirer ${name}`,
    removed: (name) => `${name} est retiré`,
    moveUp: (name) => `Monter ${name}`,
    moveDown: (name) => `Descendre ${name}`,
    moved: (name, place) => `${name} est maintenant numéro ${place}`,
    shareList: "Partager la liste",
    shareListHelp:
      "Toute personne qui a le lien peut voir la liste, mais pas la modifier.",
    makeLink: "Créer un lien",
    link: "Lien",
    copyLink: "Copier le lien",
    stopSharing: "Arrêter le partage",
    deleteList: "Supprimer la liste",
    deleteListHelp: "La liste disparaît pour toujours. Les gestes restent.",
    deleteListSure: "Oui, supprimer cette liste",
    failed: "Cela n'a pas fonctionné. Réessayez.",
    refused: {
      signed_out: "Connectez-vous d'abord.",
      wrong_code:
        "Ce code ne fonctionne pas. Vérifiez-le ou demandez-en un nouveau.",
      too_many: "Trop d'essais. Attendez 10 minutes.",
      not_found: "Cela n'existe plus.",
      too_many_lists: "Vous pouvez avoir 100 listes. Supprimez-en une d'abord.",
      list_full: "Cette liste est pleine. Elle contient 500 gestes.",
      list_changed: "La liste a changé entre-temps. Réessayez.",
      last_admin:
        "Vous êtes le dernier administrateur. Nommez d'abord quelqu'un d'autre.",
      not_allowed: "Seul un enseignant ou un administrateur peut faire ceci.",
      changed:
        "Quelqu'un d'autre a modifié ceci entre-temps. Rechargez la page.",
      no_video: "Ajoutez d'abord une vidéo.",
      no_name: "Donnez aussi un nom à la traduction.",
      bad_video:
        "Choisissez une vidéo de 100 Mo et 60 secondes au maximum, en MP4 ou MOV.",
      video_failed:
        "Nous ne pouvons pas convertir cette vidéo. Exportez-la en MP4 avec H.264 et réessayez.",
      bad_drawing:
        "Choisissez un PNG ou un JPEG de 512 Ko et 1200 pixels au maximum.",
      pdf_too_big:
        "Cette leçon est trop grande pour un PDF. Il peut contenir 150 gestes et 15 Mo de dessins.",
      was_sponsored:
        "Ce geste a eu un parrain, donc nous le gardons. Ne le publiez plus si personne ne peut le voir.",
      not_published: "Un des gestes n'est pas publié. Publiez-le d'abord.",
      no_payments:
        "Le parrainage n'est pas possible pour le moment. Réessayez plus tard.",
      bad_form:
        "Vérifiez le formulaire. Quelque chose est incorrect ou manque.",
      bad_vat: "Ce numéro de TVA est incorrect. Vérifiez les 10 chiffres.",
      bad_logo:
        "Choisissez un PNG, JPEG ou WebP de 2 Mo et 2000 pixels de large ou de haut au maximum.",
      too_many_checkouts:
        "Trop de parrainages ont été commencés aujourd'hui. Réessayez demain.",
      no_links:
        "Laissez les liens de côté, comme www. ou https://. Écrivez seulement votre nom et quels gestes.",
      look_in_mollie:
        "Ceci vient de l'ancienne application, donc rien n'est à rembourser ici. Regardez dans Mollie ce qui est déjà remboursé et remboursez-y le reste. Clôturez ensuite vous-même la rétractation.",
      ask_mollie_later:
        "Mollie ne répond pas pour le moment, nous ne savons donc pas ce qui y est déjà remboursé. Rien n'a changé. Réessayez plus tard.",
      too_many_withdrawals:
        "Ce formulaire a été envoyé trop souvent aujourd'hui. Envoyez votre rétractation à info@smog.vlaanderen, cela compte aussi.",
      gesture_taken:
        "Quelqu'un vous a devancé pour un de vos gestes. Rechargez la page et choisissez-en un autre.",
      not_ready: "Ce n'est pas encore prêt. Réessayez plus tard.",
      payment_failed:
        "Le paiement ne fonctionne pas pour le moment. Réessayez plus tard.",
      renewal_waits:
        "Un paiement pour prolonger est encore ouvert. Réessayez dans un jour.",
    },
  },
};

type Texts = {
  language: string;
  chooseLanguage: string;
  title: string;
  intro: string;
  allGestures: string;
  notFound: string;
  notFoundHelp: string;
  searchLabel: string;
  search: string;
  category: string;
  allCategories: string;
  count: (n: number) => string;
  nothing: string;
  video: (name: string) => string;
  keywords: string;
  categories: string;
  share: string;
  copied: string;
  copyFailed: string;
  qr: string;
  qrAlt: (name: string) => string;
  courseTip: string;
  courseLink: string;
  sponsoredBy: string;
  sponsorThis: string;
  menu: string;
  gestures: string;
  signIn: string;
  continueWith: Record<Provider, string>; // the words Google and Apple allow
  signInErrors: Record<Exclude<SignInError, "too_many">, string>;
  signOut: string;
  email: string;
  signInIntro: string;
  sendCode: string;
  codeSent: (email: string) => string;
  code: string;
  otherEmail: string;
  codeSubject: (code: string) => string;
  codeIntro: string;
  codeHelp: string;
  account: string;
  name: string;
  save: string;
  saved: string;
  deleteAccount: string;
  deleteAccountHelp: string;
  deleteAccountSure: string;
  favorites: string;
  noFavorites: string;
  guestFavorites: string;
  addFavorite: string;
  removeFavorite: string;
  myLists: string;
  noLists: string;
  newList: string;
  createList: string;
  notes: string;
  editList: string;
  emptyList: string;
  addToList: string;
  addGesture: string;
  add: string;
  added: (name: string) => string;
  remove: (name: string) => string;
  removed: (name: string) => string;
  moveUp: (name: string) => string;
  moveDown: (name: string) => string;
  moved: (name: string, place: number) => string;
  shareList: string;
  shareListHelp: string;
  makeLink: string;
  link: string;
  copyLink: string;
  stopSharing: string;
  deleteList: string;
  deleteListHelp: string;
  deleteListSure: string;
  failed: string;
  refused: Record<RefusedCode, string>;
};

/** The texts in the language of the visitor. */
export const useTexts = () =>
  texts[useLoaderData({ from: "__root__" }).locale] ?? texts.nl;

/** The title of a page, for `head`. The first match is the root. */
export const pageTitle = (
  matches: { loaderData?: unknown }[],
  pick: (t: Texts) => string,
) => {
  const root = matches[0]?.loaderData as { locale: Locale } | undefined;
  const t = texts[root?.locale ?? "nl"];
  return { title: `${pick(t)} | ${t.title}` };
};
