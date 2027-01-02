import type { WorkBook } from "@/lib/arbeit-daten";
import { restSign, thenText, type Card } from "@/lib/arbeit-reden";
import { dayOf, type Day } from "@/lib/arbeit-schritte";
import { BLOCK_NAMES, calmLeft, minutesOf, type BlockKind } from "@/lib/arbeitstag";

/**
 * Der Arbeitstag zum Hinsehen: was oben im Zimmer steht, der Tag als Liste und
 * das eine Stück „Arbeit“ für das Zimmer Heute. Wie es aussieht, entscheidet
 * das Zimmer. Alles rein.
 */

/** Eine eigene Arbeitsaufgabe mit Uhrzeit. */
export type Timed = { id: string; title: string; time: string; done: boolean };

/** Ist gerade Arbeitszeit? Sonst ist das Zimmer leer und dunkel. */
export const atWork = (day: Day | null): day is Day => day !== null && day.kind.works && day.moment.phase === "arbeit";

/** Die Info oben: wie lange noch, was läuft, was danach kommt. Ein Stichwort steht hier nie, nur der Name des Blocks. */
export type Head = Pick<Card, "big" | "unit" | "name" | "then"> & { /** Gerade ist keine Arbeitszeit. */ rest: boolean };
export function headOf(book: WorkBook): Head {
  const day = dayOf(book);
  if (!day) return { name: "Arbeitszeit", then: "Noch nicht eingetragen", rest: true };
  if (!atWork(day)) { const { name, then } = restSign(book, day); return { name, then, rest: true }; }
  const { block, left } = day.moment, calm = calmLeft(left);
  return { big: String(calm), unit: calm === 1 ? "Minute" : "Minuten", name: BLOCK_NAMES[block!.kind], then: thenText(day.moment, day.blocks.at(-1)!.to), rest: false };
}

export type Row = { kind: BlockKind; name: string; from: string; to: string; minutes: number; state: "war" | "jetzt" | "kommt"; tasks: readonly Timed[] };
/** Der Tag, Zeile für Zeile. Jede Aufgabe liegt in genau einer: Was vor dem Anfang oder nach Feierabend liegt, steht in der ersten oder letzten. */
export function rowsOf({ blocks }: Pick<Day, "blocks">, now: string, tasks: readonly Timed[] = []): Row[] {
  const sorted = [...tasks].sort((a, b) => a.time.localeCompare(b.time)), last = blocks.length - 1;
  return blocks.map((block, n) => {
    const { kind, from, to } = block;
    return { kind, name: BLOCK_NAMES[kind], from, to, minutes: minutesOf(block), state: to <= now ? "war" : from <= now ? "jetzt" : "kommt", tasks: sorted.filter(({ time }) => (n === 0 || time >= from) && (n === last || time < to)) };
  });
}

/** Welche eigene Aufgabe auf der Karte steht: die erste offene, die vor dem Ende dieses Blocks dran ist. */
export const dueTask = ({ moment: { block } }: Pick<Day, "moment">, tasks: readonly Timed[]): Timed | null =>
  (block && [...tasks].sort((a, b) => a.time.localeCompare(b.time)).find(({ done, time }) => !done && time < block.to)) || null;

/** Für den Tageslauf in „Heute“: ein einziges Stück, ohne zu sagen, was darin steckt. Im Urlaub, am Wochenende und ohne feste Zeiten keines. */
export function workSpan(book: Pick<WorkBook, "now" | "times" | "leave" | "steps">): { from: string; to: string; name: string }[] {
  const day = dayOf(book);
  return day && day.kind.works && day.blocks.length > 0 ? [{ from: day.blocks[0].from, to: day.blocks.at(-1)!.to, name: "Arbeit" }] : [];
}
