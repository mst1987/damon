import type { Purchase } from "@/lib/alltag";

/**
 * Was regelmässig auf dem Einkaufszettel steht. Reine Rechnung aus den Tagen,
 * an denen ein Artikel aufkam – je länger Damon mitliest, desto besser.
 */

export type Habit = {
  name: string;
  amount: string | null;
  /** An wie vielen Tagen der Artikel aufkam. */
  times: number;
  /** Üblicher Abstand in Tagen. */
  every: number;
  /** Tage seit dem letzten Mal. */
  since: number;
};

export const HABIT_DAYS = 120;

const DAY = 86_400_000;
const between = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const keyOf = (name: string) => name.trim().toLowerCase();

/** Am ehesten Fehlendes zuerst; was schon auf der Liste steht, fehlt nicht. */
export function habits(
  purchases: readonly Purchase[],
  onList: readonly { name: string }[],
  today: string
): Habit[] {
  const listed = new Set(onList.map(({ name }) => keyOf(name)));
  const groups = new Map<string, Purchase[]>();
  for (const entry of purchases) {
    const key = keyOf(entry.name);
    if (!listed.has(key)) groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  return [...groups.values()]
    .flatMap((entries): Habit[] => {
      const days = [...new Set(entries.map(({ day }) => day))].sort();
      if (days.length < 2) return [];
      const last = entries.reduce((a, b) => (b.day >= a.day ? b : a));
      return [
        {
          name: last.name,
          amount: last.amount,
          times: days.length,
          every: Math.max(1, Math.round(between(days[0], days.at(-1)!) / (days.length - 1))),
          since: between(days.at(-1)!, today),
        },
      ];
    })
    .sort((a, b) => b.since / b.every - a.since / a.every || b.times - a.times || a.name.localeCompare(b.name));
}

/** Wird es Zeit? Erst ab drei Malen – zweimal ist noch keine Gewohnheit. */
export const isDue = (habit: Habit) => habit.times >= 3 && habit.since >= habit.every;
