import { dueNow, type PlanItem } from "@/lib/plan";
import { enumerateShort, type Now } from "@/lib/zeit";

/**
 * Die Heute-Karte: eine stille Benachrichtigung, die liegen bleibt – so nah an
 * einem Widget, wie eine Web-App kommt. Für sie gilt dieselbe Regel wie für die
 * Bühne: Eine Aufgabe steht erst darauf, wenn sie ansteht, sonst ein Tipp.
 * Verschickt wird sie nur, wenn sich ihr Inhalt ändert.
 */

export const CARD_TAG = "heute";
/** Vorher und nachher bleibt es dunkel. */
export const CARD_HOURS = { from: "07:00", to: "22:30" };

export type Card = { title: string; text: string; item: Pick<PlanItem, "id" | "source"> | null };

export function dayCard(input: {
  open: readonly PlanItem[];
  doneCount: number;
  closed: boolean;
  now: Now;
  /** Der erste Tipp für den Tag (`tipps.ts`). */
  tip?: string;
}): Card | null {
  const { open, doneCount, closed, now, tip } = input;
  const card = (title: string, text: string, item: Card["item"] = null) => ({ title, text, item });
  if (closed) return card("Feierabend", "Bis morgen melde ich mich nicht mehr.");

  const due = dueNow(open, now);
  if (due) {
    const rest = open.filter((item) => item !== due).map(({ title }) => title);
    return card(`${due.time} ${due.title}`, rest.length > 0 ? `Danach ${enumerateShort(rest)}.` : "Danach ist frei.", { id: due.id, source: due.source });
  }
  if (open.length === 0) {
    if (doneCount > 0) return card("Alles geschafft", `${doneCount === 1 ? "Eine Sache" : `${doneCount} Dinge`} erledigt.`);
    return tip ? card("Heute steht nichts an", tip) : null;
  }
  return card(open.length === 1 ? "Heute noch eine Sache" : `Heute noch ${open.length} Dinge`, tip ?? `${enumerateShort(open.map(({ title }) => title))}.`);
}
