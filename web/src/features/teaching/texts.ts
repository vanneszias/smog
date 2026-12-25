import { useLoaderData } from "@tanstack/react-router";
import type { Locale } from "../../locales";
import type { noteFields } from "./rules";

/** Only pages for teachers load these. */
export const teachingTexts: Record<Locale, TeachingTexts> = {
  nl: {
    lessons: "Lessen",
    lessonsHelp: "Elke leerkracht kan deze lessen bekijken.",
    noLessons: "Er zijn nog geen lessen.",
    newLesson: "Nieuwe les",
    createLesson: "Les maken",
    emptyLesson: "Deze les is nog leeg.",
    deleteLesson: "Les verwijderen",
    deleteLessonHelp:
      "De les verdwijnt voor altijd. De gebaren blijven bestaan.",
    deleteLessonSure: "Ja, verwijder deze les",
    pdf: "PDF",
    pdfWithNotes: "PDF met notities",
    notes: "Notities en tekeningen",
    notesHelp: "Alleen leerkrachten en beheerders zien dit.",
    fields: {
      handshape: "Handconfiguratie (HC)",
      place: "Plaats (PL)",
      orientation: "Oriëntatie (OR)",
      movement: "Beweging (BW)",
      note: "Notitie",
    },
    credit: "Wie maakte de tekeningen?",
    drawing: (place) => `Tekening ${place}`,
    drawingAlt: (place, name) => `Tekening ${place} van het gebaar ${name}`,
    drawingFile: "PNG of JPEG, tot 512 KB en 1200 pixels",
    upload: "Uploaden",
    removeDrawing: (place) => `Verwijder tekening ${place}`,
  },
  en: {
    lessons: "Lessons",
    lessonsHelp: "Every teacher can see these lessons.",
    noLessons: "There are no lessons yet.",
    newLesson: "New lesson",
    createLesson: "Make lesson",
    emptyLesson: "This lesson is still empty.",
    deleteLesson: "Delete lesson",
    deleteLessonHelp: "The lesson is gone for good. The gestures stay.",
    deleteLessonSure: "Yes, delete this lesson",
    pdf: "PDF",
    pdfWithNotes: "PDF with notes",
    notes: "Notes and drawings",
    notesHelp: "Only teachers and admins see this.",
    fields: {
      handshape: "Handshape (HC)",
      place: "Place (PL)",
      orientation: "Orientation (OR)",
      movement: "Movement (BW)",
      note: "Note",
    },
    credit: "Who made the drawings?",
    drawing: (place) => `Drawing ${place}`,
    drawingAlt: (place, name) => `Drawing ${place} of the gesture ${name}`,
    drawingFile: "PNG or JPEG, up to 512 KB and 1200 pixels",
    upload: "Upload",
    removeDrawing: (place) => `Remove drawing ${place}`,
  },
  fr: {
    lessons: "Leçons",
    lessonsHelp: "Chaque enseignant peut voir ces leçons.",
    noLessons: "Il n'y a pas encore de leçons.",
    newLesson: "Nouvelle leçon",
    createLesson: "Créer la leçon",
    emptyLesson: "Cette leçon est encore vide.",
    deleteLesson: "Supprimer la leçon",
    deleteLessonHelp:
      "La leçon disparaît pour toujours. Les gestes continuent d'exister.",
    deleteLessonSure: "Oui, supprimer cette leçon",
    pdf: "PDF",
    pdfWithNotes: "PDF avec les notes",
    notes: "Notes et dessins",
    notesHelp: "Seuls les enseignants et les administrateurs voient ceci.",
    fields: {
      handshape: "Configuration de la main (HC)",
      place: "Emplacement (PL)",
      orientation: "Orientation (OR)",
      movement: "Mouvement (BW)",
      note: "Note",
    },
    credit: "Qui a fait les dessins ?",
    drawing: (place) => `Dessin ${place}`,
    drawingAlt: (place, name) => `Dessin ${place} du geste ${name}`,
    drawingFile: "PNG ou JPEG, jusqu'à 512 Ko et 1200 pixels",
    upload: "Envoyer",
    removeDrawing: (place) => `Supprimer le dessin ${place}`,
  },
};

type TeachingTexts = {
  lessons: string;
  lessonsHelp: string;
  noLessons: string;
  newLesson: string;
  createLesson: string;
  emptyLesson: string;
  deleteLesson: string;
  deleteLessonHelp: string;
  deleteLessonSure: string;
  pdf: string;
  pdfWithNotes: string;
  notes: string;
  notesHelp: string;
  fields: Record<(typeof noteFields)[number], string>;
  credit: string;
  drawing: (place: string) => string;
  drawingAlt: (place: string, name: string) => string;
  drawingFile: string;
  upload: string;
  removeDrawing: (place: string) => string;
};

export const useTeachingTexts = () =>
  teachingTexts[useLoaderData({ from: "__root__" }).locale];
