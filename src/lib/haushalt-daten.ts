import type { PlanItem } from "@/lib/plan";
import { isDay, isTime } from "@/lib/zeit";

/** Was Damon vom Haushaltshilfer braucht – geprüft, weil es von aussen kommt. */
export type Household = { tasks: PlanItem[]; shopping: string[]; meal: string | null };

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

export function parseHousehold(value: unknown): Household | null {
  const { aufgaben, einkauf, essen } = record(value);
  if (!Array.isArray(aufgaben) || !Array.isArray(einkauf)) return null;

  return {
    tasks: aufgaben.flatMap((entry): PlanItem[] => {
      const { id, titel, faellig, uhrzeit, wiederkehrend, erinnert } = record(entry);
      if (typeof id !== "string" || typeof titel !== "string") return [];
      return [
        {
          id,
          source: "haushalt",
          title: titel,
          day: typeof faellig === "string" && isDay(faellig) ? faellig : null,
          time: typeof uhrzeit === "string" && isTime(uhrzeit) ? uhrzeit : null,
          routine: wiederkehrend === true,
          ...(erinnert === true && { notified: true }),
        },
      ];
    }),
    shopping: einkauf.flatMap((entry) => {
      const { name } = record(entry);
      return typeof name === "string" ? [name] : [];
    }),
    meal: typeof essen === "string" ? essen : null,
  };
}
