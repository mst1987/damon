/**
 * Die eigenen Projekte, aus denen Damon Tickets macht. Ein weiteres braucht nur
 * einen Eintrag hier: Auswahl, Farbe und Hinweis kommen alle von dieser Liste.
 */

/** Womit man ein Projekt erkennt, im Zimmer und auf dem Zettel. „klotz“ steht für eines, das noch kein eigenes Modell hat. */
export type ProjectModel = "burg" | "zelt" | "wohnung" | "klotz";

export type Project = {
  name: string;
  /** Kann jeder lesen, was dort steht? Dann sagt Damon es vor jedem Abschicken. Im Zweifel `true`. */
  public: boolean;
  /**
   * Geht es nach dem Übernehmen von selbst online? Daran hängt, was auf dem OK-Knopf steht und was Damon danach sagt.
   * `false` heisst: übernommen, aber noch nicht online. Wird das eingerichtet, ändert sich nur dieser Wert.
   */
  goesOnline: boolean;
  tone: string;
  model: ProjectModel;
  /** Wortanfänge, an denen Damon es erkennt. Mit Leerzeichen am Ende zählt nur das ganze Wort. */
  words: readonly string[];
};

export const PROJECTS = {
  tbc: {
    name: "TBC Sim",
    public: false,
    goesOnline: true,
    tone: "#cfc5f2",
    model: "burg",
    words: ["tbc ", "sim ", "simulator", "raid", "boss", "gilde", "rangliste", "aufstellung", "talent", "beute"],
  },
  event: {
    name: "Eventhelper",
    public: true,
    goesOnline: true,
    tone: "#bcd8f0",
    model: "zelt",
    words: ["event", "termin", "kalender", "absage", "abgesagt", "zusage", "zugesagt", "einladung", "gäste", "gast ", "anmeldung"],
  },
  damon: {
    name: "Damon",
    public: true,
    goesOnline: false,
    tone: "#f6b9ad",
    model: "wohnung",
    words: ["damon", "wohnung", "zettel", "einkauf", "routine", "wetter", "zeitung", "sprechblase"],
  },
} as const satisfies Record<string, Project>;

export type ProjectId = keyof typeof PROJECTS;

export const PROJECT_IDS = Object.keys(PROJECTS) as ProjectId[];
export const isProject = (value: unknown): value is ProjectId => typeof value === "string" && Object.hasOwn(PROJECTS, value);

/** Um welches Projekt es geht. Passen zwei gleich gut, rät er nicht: Es könnte das öffentliche sein. */
export function projectIn(text: string): ProjectId | null {
  const words = (text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map((word) => `${word} `);
  const hits = PROJECT_IDS.map((id) => ({ id, count: words.filter((word) => PROJECTS[id].words.some((start) => word.startsWith(start))).length }));
  const [best, second] = hits.sort((a, b) => b.count - a.count);
  return best.count > 0 && best.count > (second?.count ?? 0) ? best.id : null;
}
