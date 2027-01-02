import type { WorkBook } from "@/lib/arbeit-daten";
import { dayOf, inMinutes, openOf } from "@/lib/arbeit-schritte";
import { minutesOf, plus, spoken, type Block } from "@/lib/arbeitstag";
import { mealOn } from "@/lib/essen-antworten";
import type { Message } from "@/lib/push";

/**
 * Wann sich Damon bei der Arbeit am Handy meldet: höchstens sechsmal am Tag,
 * jede Nachricht ersetzt die vorige, und nur die vor dem Meeting darf brummen.
 * Ein Stichwort steht nie darin, der Sperrbildschirm liegt ja offen da. Ein Test
 * hält beides fest. Alles rein.
 */
export type WorkCallUp = { /** Merkt sich der Wecker, damit sie nur einmal kommt. */ key: string; time: string; title: string; text: string; /** Darf brummen. */ loud: boolean };
export const MAX_CALLS = 6;
/** So lange vor dem Meeting. */
export const AHEAD = 5;
/** So viele Minuten später lohnt sich eine Nachricht noch. */
const STILL = 4;

export function callsOn(book: WorkBook): WorkCallUp[] {
  const day = dayOf(book); if (!day?.kind.works || day.blocks.length === 0) return [];
  const { blocks } = day, { due, hello } = openOf(book, day), of = (kind: Block["kind"]) => blocks.filter((one) => one.kind === kind), [first] = blocks, [lunch] = of("lunch"), [meeting] = of("meeting"), [close] = of("close");
  const noon = lunch?.from ?? meeting?.from ?? plus(first.from, 240), pauses = of("pause"), early = pauses.find(({ from }) => from < noon), late = pauses.find(({ from }) => from >= noon);
  const calls: WorkCallUp[] = [], add = (key: string, time: string, title: string, text: string, loud = false) => calls.push({ key, time, title, text, loud });
  // Wer schon da ist, muss nicht begrüsst werden.
  if (!hello && first.kind === "start") add("start", first.from, "Dein Tag liegt bereit", meeting ? `Meeting um ${spoken(meeting.from)}, Feierabend um ${spoken(blocks.at(-1)!.to)}.` : `Feierabend um ${spoken(blocks.at(-1)!.to)}.`);
  const rest = (key: string, one: Block | undefined) => { if (one) add(key, one.from, "Pause", `${inMinutes(minutesOf(one)).replace(/^./, (letter) => letter.toUpperCase())}. Steh kurz auf.`); };
  rest("pause-1", early);
  if (lunch) { const meal = book.away.includes(book.now.day) ? null : mealOn(book.meals, book.now.day); add("mittag", lunch.from, "Mittag", meal ? (meal.leftover ? "Die Reste müssen nur warm werden." : `Heute gibt es ${meal.title}.`) : "Lass den Rechner kurz allein."); }
  if (meeting) add("meeting", plus(meeting.from, -AHEAD), `Meeting um ${spoken(meeting.from)}`, `In ${inMinutes(AHEAD)} geht es los.`, true);
  rest("pause-2", late);
  if (close) add("abschluss", close.from, "Gleich Feierabend", "Schreib dir noch auf, wo es weitergeht.");
  if (due) {
    // Fällt es mit einer anderen zusammen, steht es dort mit dabei.
    const same = calls.find(({ time }) => time === due), text = "Da wollte vorhin noch jemand etwas von dir.";
    if (same) same.text = `${same.text} ${text}`; else add(`gebraucht-${due}`, due, "Kurz gemerkt", text);
  }
  // Zu viele? Dann entfallen zuerst die Pausen.
  for (const key of ["pause-2", "pause-1", "start"]) if (calls.length > MAX_CALLS) { const n = calls.findIndex((one) => one.key === key); if (n >= 0) calls.splice(n, 1); }
  return calls.sort((a, b) => a.time.localeCompare(b.time)).slice(0, MAX_CALLS);
}

/** Alle teilen sich eine Marke: Die nächste ersetzt die vorige. */
export const WORK_TAG = "arbeit";
/** Als Nachricht ans Handy. Ob die laute brummt oder klingelt, entscheidet dort die Einstellung der App. */
export const messageOf = ({ title, text, loud }: WorkCallUp): Message => ({ title, text, url: "/?zimmer=arbeit", tag: WORK_TAG, keep: loud ? AHEAD * 60 : 600, ...(loud ? { urgent: true } : { soft: true }) });
/** Eine eigene Arbeitsaufgabe mit Uhrzeit: Worum es geht, sieht man erst in der App. */
export const taskMessage = (time: string): Pick<Message, "title" | "text" | "soft"> => ({ title: `Um ${spoken(time)} hattest du etwas vor`, text: "Tipp drauf, dann zeig ich es dir.", soft: true });

/** Was jetzt hinausgeht, wenn es noch nicht draussen war. */
export const callNow = (book: WorkBook, sent: (key: string) => boolean): WorkCallUp | null =>
  callsOn(book).findLast(({ key, time }) => time <= book.now.time && book.now.time < plus(time, STILL) && !sent(key)) ?? null;
