import { useLoaderData } from "@tanstack/react-router";
import type { Locale } from "./db/schema";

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
};

/** The texts in the language of the visitor. */
export const useTexts = () => texts[useLoaderData({ from: "__root__" })];
