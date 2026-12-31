import type { PlanItem } from "@/lib/plan";
import { toMinutes, type Now } from "@/lib/zeit";

/** Die Bühne auf der Startseite: Himmel nach Uhrzeit, darunter der Tag als Linie. */

export type Phase = "frueh" | "tag" | "abend" | "nacht";

export function phaseOf(time: string): Phase {
  if (time >= "05:00" && time < "09:30") return "frueh";
  if (time >= "09:30" && time < "17:00") return "tag";
  if (time >= "17:00" && time < "21:00") return "abend";
  return "nacht";
}

/** Vom Silvesterabend bis zum Neujahrsmorgen, und am Neujahrsabend noch einmal. */
export function isNewYear({ day, time }: Now): boolean {
  if (day.endsWith("-12-31")) return time >= "18:00";
  return day.endsWith("-01-01") && (time < "05:00" || time >= "18:00");
}

/** Was Damon zur Begrüßung sagt. `name` steht hier bewusst nicht: Er kennt nur einen Menschen. */
export function greetingFor({ day, time }: Now, open: number): string {
  if (day.endsWith("-01-01")) return `Frohes neues Jahr ${day.slice(0, 4)}!`;
  if (day.endsWith("-12-31") && time >= "18:00") return "Guten Rutsch!";
  if (/-12-2[4-6]$/.test(day)) return "Frohe Weihnachten!";
  const phase = phaseOf(time);
  if (phase === "nacht") return time < "05:00" ? "Noch wach?" : "Langsam ist Feierabend.";
  if (open === 0) return "Heute drückt nichts.";
  if (phase === "frueh") return "Guten Morgen!";
  if (phase === "abend") return open === 1 ? "Eins noch, dann ist frei." : "Den Rest schaffen wir auch.";
  return open === 1 ? "Nur eine Sache heute." : "Eins nach dem anderen.";
}

const START = toMinutes("06:00");
const END = toMinutes("24:00");

/** Wo eine Uhrzeit auf der Linie liegt, in Prozent. Vor sechs Uhr ganz links. */
export function position(time: string): number {
  const share = (toMinutes(time) - START) / (END - START);
  return Math.round(Math.min(Math.max(share, 0), 1) * 1000) / 10;
}

export type Pin = { id: string; title: string; left: number; row: 0 | 1; done: boolean };

/** So viel Abstand braucht ein Zeichen auch auf dem Handy. */
const GAP = 9.5;

/** Alles mit Uhrzeit für heute. Was zu dicht liegt, rückt in die zweite Reihe. */
export function pinsFor(open: readonly PlanItem[], done: readonly PlanItem[], today: string): Pin[] {
  const last = [-Infinity, -Infinity];
  return [
    ...open.filter((item) => item.day === today).map((item) => ({ item, done: false })),
    ...done.map((item) => ({ item, done: true })),
  ]
    .filter(({ item }) => item.time !== null)
    .sort((a, b) => a.item.time!.localeCompare(b.item.time!))
    .map(({ item, done: isDone }) => {
      const left = position(item.time!);
      const row = left - last[0] >= GAP || last[0] <= last[1] ? 0 : 1;
      last[row] = left;
      return { id: `${item.source}-${item.id}`, title: item.title, left, row, done: isDone };
    });
}
