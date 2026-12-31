import { pickNext, type PlanItem } from "@/lib/plan";
import { enumerate, type Now } from "@/lib/zeit";

/**
 * Die Heute-Karte: eine stille Benachrichtigung, die liegen bleibt und immer
 * das Nächste zeigt – so nah an einem Widget, wie eine Web-App kommt. Verschickt
 * wird sie nur, wenn sich ihr Inhalt ändert.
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
}): Card | null {
  const { open, doneCount, closed, now } = input;
  if (closed) return { title: "Feierabend", text: "Bis morgen melde ich mich nicht mehr.", item: null };
  const next = pickNext(open, now)?.item;
  if (!next) {
    if (doneCount === 0) return null;
    return { title: "Alles geschafft", text: `${doneCount === 1 ? "Eine Sache" : `${doneCount} Dinge`} erledigt.`, item: null };
  }
  const rest = open.filter((item) => item !== next).map(({ title }) => title);
  const after = rest.length > 3 ? `${rest.slice(0, 2).join(", ")} und ${rest.length - 2} weitere` : enumerate(rest);
  return {
    title: next.time && next.day === now.day ? `${next.time} ${next.title}` : next.title,
    text: after ? `Danach ${after}.` : "Danach ist frei.",
    item: { id: next.id, source: next.source },
  };
}
