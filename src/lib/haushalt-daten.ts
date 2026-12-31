import type { PlanItem } from "@/lib/plan";
import { isDay, isTime } from "@/lib/zeit";

/**
 * Was Damon vom Haushaltshilfer braucht – geprüft, weil es von aussen kommt.
 *
 * Ältere Stände dort nennen Artikel ohne Kennung und kennen weder Wagen noch
 * die nächsten Tage. Dann bleibt das Neue leer, statt dass alles fehlt.
 */

export type Article = {
  /** `null` heisst: Die Gegenstelle ist zu alt, um den Artikel zu ändern. */
  id: string | null;
  name: string;
  amount: string | null;
  category: string;
  /** Seit welchem Tag er auf der Liste steht. Ältere Stände der Gegenstelle nennen ihn nicht. */
  since: string | null;
};

export type Meal = { day: string; title: string };

export type Household = {
  /** Heute Fälliges und Liegengebliebenes. */
  tasks: PlanItem[];
  done: PlanItem[];
  /** Die nächsten sieben Tage. */
  upcoming: PlanItem[];
  shopping: Article[];
  cart: Article[];
  meal: string | null;
  meals: Meal[];
};

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOr = <T>(value: unknown, other: T) => (typeof value === "string" ? value : other);

function toItem(entry: unknown, day?: string): PlanItem[] {
  const { id, titel, faellig, uhrzeit, wiederkehrend, erinnert } = record(entry);
  if (typeof id !== "string" || typeof titel !== "string") return [];
  return [
    {
      id,
      source: "haushalt",
      title: titel,
      day: typeof faellig === "string" && isDay(faellig) ? faellig : (day ?? null),
      time: typeof uhrzeit === "string" && isTime(uhrzeit) ? uhrzeit : null,
      routine: wiederkehrend === true,
      ...(erinnert === true && { notified: true }),
    },
  ];
}

function toArticle(entry: unknown): Article[] {
  const { id, name, menge, kategorie, seit } = record(entry);
  if (typeof name !== "string") return [];
  const since = typeof seit === "string" && isDay(seit) ? seit : null;
  return [{ id: textOr(id, null), name, amount: textOr(menge, null), category: textOr(kategorie, "Sonstiges"), since }];
}

export function parseHousehold(value: unknown): Household | null {
  const { tag, aufgaben, erledigt, demnaechst, einkauf, imWagen, essen, essensplan } = record(value);
  if (!Array.isArray(aufgaben) || !Array.isArray(einkauf)) return null;
  const today = typeof tag === "string" && isDay(tag) ? tag : undefined;

  return {
    tasks: aufgaben.flatMap((entry) => toItem(entry)),
    done: list(erledigt).flatMap((entry) => toItem(entry, today)),
    upcoming: list(demnaechst).flatMap((entry) => toItem(entry)).filter((item) => item.day !== null),
    shopping: einkauf.flatMap(toArticle),
    cart: list(imWagen).flatMap(toArticle),
    meal: textOr(essen, null),
    meals: list(essensplan).flatMap((entry) => {
      const { tag: day, titel } = record(entry);
      return typeof day === "string" && isDay(day) && typeof titel === "string" ? [{ day, title: titel }] : [];
    }),
  };
}

/** Was das Mitglied in den letzten Wochen geschafft hat. */
export function parseHistory(value: unknown): { day: string; title: string }[] {
  return list(record(value).erledigt).flatMap((entry) => {
    const { tag, titel } = record(entry);
    return typeof tag === "string" && isDay(tag) && typeof titel === "string" ? [{ day: tag, title: titel }] : [];
  });
}
