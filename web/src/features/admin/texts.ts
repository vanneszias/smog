import { useLoaderData } from "@tanstack/react-router";
import type { Locale } from "../../locales";
import type { User } from "../account/account";
import type { Action } from "./log";
import { maxCategories, maxKeyword, maxKeywords } from "./rules";

type AdminTexts = {
  admin: string;
  gestures: string;
  categories: string;
  users: string;
  sponsorships: string;
  log: string;
  filter: string;
  onlyUnpublished: string;
  unpublished: string;
  newGesture: string;
  description: string;
  keywordsHelp: string;
  categoriesHelp: string;
  translationHelp: string;
  published: string;
  newVideo: string;
  sending: string;
  deleteGesture: string;
  deleteGestureHelp: string;
  newCategory: string;
  deleteCategoryHelp: string;
  searchUsers: string;
  found: (n: number) => string;
  role: string;
  roles: Record<User["role"], string>;
  deleteUserHelp: string;
  sure: string;
  emptyLog: string;
  who: string;
  what: string;
  target: string;
  when: string;
  gone: string;
  actions: Record<Action, string>;
};

/** Only for admins, so other visitors never load these. */
export const adminTexts: Record<Locale, AdminTexts> = {
  nl: {
    admin: "Beheer",
    gestures: "Gebaren",
    categories: "Categorieën",
    users: "Gebruikers",
    sponsorships: "Sponsoringen",
    log: "Logboek",
    filter: "Filter op naam",
    onlyUnpublished: "Alleen niet gepubliceerd",
    unpublished: "niet gepubliceerd",
    newGesture: "Nieuw gebaar",
    description: "Beschrijving",
    keywordsHelp: `Zet een komma tussen trefwoorden. Hoogstens ${maxKeywords}, van elk hoogstens ${maxKeyword} tekens.`,
    categoriesHelp: `Kies er hoogstens ${maxCategories}.`,
    translationHelp:
      "Laat de naam leeg als er geen vertaling is. Bezoekers zien dan het Nederlands.",
    published: "Gepubliceerd",
    newVideo: "Nieuwe video",
    sending: "De video wordt verstuurd en klaargemaakt. Laat deze pagina open.",
    deleteGesture: "Gebaar verwijderen",
    deleteGestureHelp:
      "Het gebaar verdwijnt voor altijd, ook uit favorieten en lijsten.",
    newCategory: "Nieuwe categorie",
    deleteCategoryHelp:
      "De categorie verdwijnt voor altijd. De gebaren blijven bestaan.",
    searchUsers: "Zoek op e-mailadres of naam",
    found: (n) =>
      n === 0
        ? "Niemand gevonden."
        : n === 1
          ? "1 gebruiker gevonden."
          : `${n} gebruikers gevonden.`,
    role: "Rol",
    roles: { user: "Gebruiker", teacher: "Leerkracht", admin: "Beheerder" },
    deleteUserHelp:
      "Het account, de favorieten en de lijsten verdwijnen voor altijd. Lessen gaan naar een beheerder.",
    sure: "Ja, verwijder",
    emptyLog: "Er is nog niets gebeurd.",
    who: "Wie",
    what: "Wat",
    target: "Waarop",
    when: "Wanneer",
    gone: "Verwijderd account",
    actions: {
      "gesture.create": "Gebaar toegevoegd",
      "gesture.update": "Gebaar veranderd",
      "gesture.delete": "Gebaar verwijderd",
      "category.create": "Categorie toegevoegd",
      "category.update": "Categorie veranderd",
      "category.move": "Categorie verplaatst",
      "category.delete": "Categorie verwijderd",
      "user.role": "Rol veranderd",
      "user.delete": "Gebruiker verwijderd",
      "sponsorship.approve": "Sponsoring goedgekeurd",
      "sponsorship.reject": "Sponsoring geweigerd",
      "sponsorship.stop": "Sponsoring stopgezet",
      "sponsorship.update": "Naam of logo van sponsor veranderd",
      "payment.paid": "Betaling op betaald gezet",
      "payment.refunded": "Betaling op terugbetaald gezet",
      "withdrawal.link": "Betaling bij herroeping gezet",
      "withdrawal.refund": "Herroeping: alles terug te betalen",
      "withdrawal.close": "Herroeping afgehandeld zonder terugbetaling",
    },
  },
  en: {
    admin: "Admin",
    gestures: "Gestures",
    categories: "Categories",
    users: "Users",
    sponsorships: "Sponsorships",
    log: "Log",
    filter: "Filter by name",
    onlyUnpublished: "Only not published",
    unpublished: "not published",
    newGesture: "New gesture",
    description: "Description",
    keywordsHelp: `Put a comma between keywords. At most ${maxKeywords}, of ${maxKeyword} characters each.`,
    categoriesHelp: `Pick at most ${maxCategories}.`,
    translationHelp:
      "Leave the name empty when there is no translation. Visitors then see the Dutch text.",
    published: "Published",
    newVideo: "New video",
    sending: "Sending and preparing the video. Keep this page open.",
    deleteGesture: "Delete gesture",
    deleteGestureHelp:
      "The gesture is gone for good, also from favorites and lists.",
    newCategory: "New category",
    deleteCategoryHelp: "The category is gone for good. The gestures stay.",
    searchUsers: "Search by email address or name",
    found: (n) =>
      n === 0
        ? "Nobody found."
        : n === 1
          ? "1 user found."
          : `${n} users found.`,
    role: "Role",
    roles: { user: "User", teacher: "Teacher", admin: "Admin" },
    deleteUserHelp:
      "The account, favorites and lists are gone for good. Lessons go to an admin.",
    sure: "Yes, delete",
    emptyLog: "Nothing happened yet.",
    who: "Who",
    what: "What",
    target: "On what",
    when: "When",
    gone: "Deleted account",
    actions: {
      "gesture.create": "Gesture added",
      "gesture.update": "Gesture changed",
      "gesture.delete": "Gesture deleted",
      "category.create": "Category added",
      "category.update": "Category changed",
      "category.move": "Category moved",
      "category.delete": "Category deleted",
      "user.role": "Role changed",
      "user.delete": "User deleted",
      "sponsorship.approve": "Sponsorship approved",
      "sponsorship.reject": "Sponsorship rejected",
      "sponsorship.stop": "Sponsorship stopped",
      "sponsorship.update": "Name or logo of sponsor changed",
      "payment.paid": "Payment marked as paid",
      "payment.refunded": "Payment marked as refunded",
      "withdrawal.link": "Payment picked for a withdrawal",
      "withdrawal.refund": "Withdrawal: all money to refund",
      "withdrawal.close": "Withdrawal closed without a refund",
    },
  },
  fr: {
    admin: "Administration",
    gestures: "Gestes",
    categories: "Catégories",
    users: "Utilisateurs",
    sponsorships: "Parrainages",
    log: "Journal",
    filter: "Filtrer par nom",
    onlyUnpublished: "Seulement les non publiés",
    unpublished: "non publié",
    newGesture: "Nouveau geste",
    description: "Description",
    keywordsHelp: `Mettez une virgule entre les mots-clés. ${maxKeywords} au maximum, de ${maxKeyword} caractères chacun.`,
    categoriesHelp: `Choisissez-en ${maxCategories} au maximum.`,
    translationHelp:
      "Laissez le nom vide s'il n'y a pas de traduction. Les visiteurs voient alors le néerlandais.",
    published: "Publié",
    newVideo: "Nouvelle vidéo",
    sending: "Envoi et préparation de la vidéo. Laissez cette page ouverte.",
    deleteGesture: "Supprimer le geste",
    deleteGestureHelp:
      "Le geste disparaît pour toujours, aussi des favoris et des listes.",
    newCategory: "Nouvelle catégorie",
    deleteCategoryHelp:
      "La catégorie disparaît pour toujours. Les gestes restent.",
    searchUsers: "Rechercher par adresse e-mail ou nom",
    found: (n) =>
      n === 0
        ? "Aucun utilisateur trouvé."
        : n === 1
          ? "1 utilisateur trouvé."
          : `${n} utilisateurs trouvés.`,
    role: "Rôle",
    roles: {
      user: "Utilisateur",
      teacher: "Enseignant",
      admin: "Administrateur",
    },
    deleteUserHelp:
      "Le compte, les favoris et les listes disparaissent pour toujours. Les leçons vont à un administrateur.",
    sure: "Oui, supprimer",
    emptyLog: "Rien ne s'est encore passé.",
    who: "Qui",
    what: "Quoi",
    target: "Sur quoi",
    when: "Quand",
    gone: "Compte supprimé",
    actions: {
      "gesture.create": "Geste ajouté",
      "gesture.update": "Geste modifié",
      "gesture.delete": "Geste supprimé",
      "category.create": "Catégorie ajoutée",
      "category.update": "Catégorie modifiée",
      "category.move": "Catégorie déplacée",
      "category.delete": "Catégorie supprimée",
      "user.role": "Rôle modifié",
      "user.delete": "Utilisateur supprimé",
      "sponsorship.approve": "Parrainage approuvé",
      "sponsorship.reject": "Parrainage refusé",
      "sponsorship.stop": "Parrainage arrêté",
      "sponsorship.update": "Nom ou logo du parrain modifié",
      "payment.paid": "Paiement marqué comme payé",
      "payment.refunded": "Paiement marqué comme remboursé",
      "withdrawal.link": "Paiement choisi pour une rétractation",
      "withdrawal.refund": "Rétractation : tout à rembourser",
      "withdrawal.close": "Rétractation traitée sans remboursement",
    },
  },
};

export const useAdminTexts = () =>
  adminTexts[useLoaderData({ from: "__root__" }).locale];
