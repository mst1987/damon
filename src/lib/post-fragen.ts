/**
 * Was Damon einmal wissen muss, bevor eine Mail zu Claude darf. Eine harmlos
 * klingende Mail aus der Firma erkennt er sonst nicht. Solange eine Frage offen
 * ist, sperrt `post-claude.ts` jede Mail. Auch im Browser erlaubt.
 */
export const TOPICS = ["arbeit", "schule", "familie"] as const;
export type Topic = (typeof TOPICS)[number];
export const isTopic = (value: unknown): value is Topic => TOPICS.some((topic) => topic === value);

export const QUESTIONS: Record<Topic, { question: string; label: string; placeholder: string }> = {
  arbeit: { question: "Von welcher Adresse schreibt dir deine Firma?", label: "Deine Firma", placeholder: "@firma.de" },
  schule: { question: "Welche Schule oder Kita schreibt dir?", label: "Schule oder Kita", placeholder: "@schule.de" },
  familie: { question: "Wie heißt deine Familie mit Nachnamen?", label: "Familienname", placeholder: "mehrere mit Komma" },
};
/** Auch das ist eine Antwort, zu jeder der drei Fragen. */
export const NONE = "Gibt es nicht";
