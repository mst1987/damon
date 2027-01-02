import { checkTimes, PLACES, type DayStep, type Note, type Place, type StepWish, type WorkBook, type WorkCall } from "@/lib/arbeit-daten";
import { costOf, dayCount, leftIn, span, stretchOf, withLeave, withoutDays } from "@/lib/arbeit-jahr";
import { fits, kindOf, minutesOf, momentOf, nextWorkday, planOf, plus, spoken, BLOCK_NAMES, type Block, type DayKind, type Moment, type PlanStep } from "@/lib/arbeitstag";
import { isAway } from "@/lib/essen";
import { mealOn } from "@/lib/essen-antworten";
import { addDays, toMinutes } from "@/lib/zeit";

/**
 * Was ein Tipp im Arbeitszimmer auslöst. Aus dem Stand und dem Aufruf werden der
 * neue Stand und ein Satz dazu; der Browser rechnet damit sofort, der Server
 * danach verbindlich (`arbeit.ts`). Alles rein.
 */

// --- Der Tag, wie er gerade steht ------------------------------------------------

export type Day = { kind: DayKind; blocks: readonly Block[]; moment: Moment };
const PLAN_STEPS: readonly string[] = ["begin", "appointment", "longer", "pause", "resume", "reviews", "meeting", "finish"] satisfies PlanStep["kind"][];
const changesPlan = (step: DayStep): step is PlanStep => PLAN_STEPS.includes(step.kind);

/** Ohne feste Zeiten gibt es keinen Plan. */
export function dayOf({ now, times, leave, steps }: Pick<WorkBook, "now" | "times" | "leave" | "steps">): Day | null {
  if (!times) return null;
  const kind = kindOf(now.day, times, leave), blocks = planOf(times, kind, steps.filter(changesPlan));
  return { kind, blocks, moment: momentOf(blocks, now.time) };
}

/** Was beginnt, bevor etwas Offenes erledigt ist, räumt es weg: Nach dem Mittag ist die Frage von vorher vorbei. */
const BORDERS: readonly Block["kind"][] = ["lunch", "meeting", "appointment", "close"];
/** So lange fragt Damon nach, ob Claude fertig ist. Danach lässt er es gut sein. */
const PATIENCE = 20;

export type Open = {
  hello: boolean; word: string | null;
  claude: { since: string; until: string } | null;
  trying: { until: string } | null;
  hold: { was: Place } | null;
  /** Um diese Uhrzeit sollte er an jemanden erinnern. */ due: string | null;
};
export function openOf({ steps, now }: Pick<WorkBook, "steps" | "now">, { blocks }: Pick<Day, "blocks">): Open {
  const open: Open = { hello: false, word: null, claude: null, trying: null, hold: null, due: null };
  const alive = (at: string) => !blocks.some(({ kind, from }) => BORDERS.includes(kind) && from > at && from <= now.time);
  for (const step of steps) switch (step.kind) {
    case "hello": open.hello = true; break;
    case "word": open.word = step.text; break;
    case "claude": open.claude = alive(step.at) ? { since: step.at, until: plus(step.at, step.minutes) } : null; break;
    case "more": if (open.claude) open.claude = { ...open.claude, until: plus(step.at, step.minutes) }; break;
    case "done": open.claude = null; break;
    case "try": open.trying = alive(step.at) ? { until: plus(step.at, step.minutes) } : null; break;
    case "solved": open.trying = null; break;
    case "hold": open.hold = alive(step.at) ? { was: step.was } : null; break;
    case "back": open.hold = null; break;
    case "remind": open.due = step.due; break;
    case "reminded": open.due = null; break;
  }
  if (open.claude && now.time >= plus(open.claude.until, PATIENCE)) open.claude = null;
  if (open.trying && now.time >= plus(open.trying.until, PATIENCE)) open.trying = null;
  return open;
}

/** So lange braucht Claude meistens: die Mitte der letzten Male. Am Anfang fünf Minuten. */
export function usualOf(usual: readonly number[]): number {
  const last = usual.slice(-MEMORY).sort((a, b) => a - b);
  return last.length === 0 ? 5 : Math.max(2, Math.min(30, last[Math.floor(last.length / 2)]));
}
const MEMORY = 7;

/** Was nicht länger liegen bleibt: die Stichworte nach dem Meeting, der Satz für nachher am Abend, der für morgen, sobald er gelesen ist und der Tag vorbei. */
export function tidy(book: WorkBook): WorkBook {
  const { now, notes, away } = book, day = dayOf(book), over = !day || (day.kind.works && day.moment.phase === "feierabend"), meeting = day?.blocks.find(({ kind }) => kind === "meeting");
  const keep = (note: Note | null, gone: boolean) => (note && !gone ? note : null);
  const next = {
    meeting: keep(notes.meeting, notes.meeting?.day !== now.day || over || (meeting !== undefined && now.time >= meeting.to)),
    nachher: keep(notes.nachher, notes.nachher?.day !== now.day || over),
    morgen: keep(notes.morgen, notes.morgen !== null && notes.morgen.day < now.day && day !== null && day.kind.works && over),
  }, ahead = away.filter((one) => one >= now.day);
  return next.meeting === notes.meeting && next.nachher === notes.nachher && next.morgen === notes.morgen && ahead.length === away.length ? book : { ...book, notes: next, away: ahead };
}

// --- Ausführen -------------------------------------------------------------------

/** `undo`: Es lässt sich mit einem Tipp zurücknehmen. */
export type Carried = { ok: true; book: WorkBook; text: string; undo?: boolean } | { ok: false; text: string };
const MAX_STEPS = 400;
const COUNT = ["null", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];
/** „fünf Minuten“, „15 Minuten“ */
export const inMinutes = (count: number): string => `${COUNT[count] ?? count} ${count === 1 ? "Minute" : "Minuten"}`;
const no = (text: string): Carried => ({ ok: false, text });
const at = (time: string) => `um ${spoken(time)}`;
/** „morgen“, „am Montag“, „am 7. April“ */
export function onDay(day: string, today: string): string {
  const ahead = Math.round((Date.parse(day) - Date.parse(today)) / 864e5), names = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  return ahead === 0 ? "heute" : ahead === 1 ? "morgen" : ahead === -1 ? "gestern" : Math.abs(ahead) < 7 ? `am ${names[new Date(`${day}T00:00:00Z`).getUTCDay()]}` : `am ${span(day, day)}`;
}

/** Was nach einer Änderung am Plan anders ist, in höchstens einem Satz. */
function changed(before: Day, after: Day, time: string): string {
  const rest = ({ blocks }: Day, kind: Block["kind"]) => blocks.filter((one) => one.kind === kind && one.from > time).reduce((sum, one) => sum + minutesOf(one), 0), lunch = ({ blocks }: Day) => blocks.find(({ kind, from }) => kind === "lunch" && from > time)?.from;
  const [old, next] = [lunch(before), lunch(after)];
  if (old && next && old !== next) return ` Mittag ist dann ${at(next)}.`;
  if (rest(after, "focus") < rest(before, "focus")) return " Der nächste Fokus wird dafür kürzer.";
  return rest(after, "small") < rest(before, "small") ? " Dafür wird der Kleinkram kürzer." : "";
}

function refusal(wish: StepWish, { moment: { block, next } }: Day): string {
  const then = next ? BLOCK_NAMES[next.kind] : "Feierabend";
  switch (wish.kind) {
    case "longer": return block?.kind === "close" ? "Mehr passt nicht mehr hinein. Gleich ist Feierabend." : `Länger geht gerade nicht, danach ist ${then} dran.`;
    case "pause": return `Gleich ist ohnehin ${then} dran.`;
    case "reviews": return "Das passt gerade nicht, oder die Reviews sind für heute schon durch.";
    case "appointment": return "Dieser Termin passt nicht mehr in deinen Tag.";
    default: return "Das geht gerade nicht.";
  }
}

/** Ginge dieser Schritt jetzt? Was nicht geht, bietet Damon gar nicht erst an. */
export function canStep(book: WorkBook, wish: StepWish): boolean {
  const day = dayOf(book), one = { ...wish, at: book.now.time } as DayStep;
  return day !== null && book.times !== null && (!changesPlan(one) || fits(book.times, day.kind, book.steps.filter(changesPlan), one));
}

function step(book: WorkBook, wish: StepWish): Carried {
  const { now } = book, day = dayOf(book);
  if (!book.times || !day) return no("Sag mir erst deine Arbeitszeiten.");
  if (!day.kind.works || day.moment.phase === "feierabend" || (day.moment.phase === "vorher" && !["begin", "hello", "appointment"].includes(wish.kind))) return no("Gerade ist keine Arbeitszeit.");
  const one = { ...wish, at: now.time } as DayStep, open = openOf(book, day);
  if (!canStep(book, wish)) return no(refusal(wish, day));
  let next: WorkBook = { ...book, steps: [...book.steps, one].slice(-MAX_STEPS) };
  // Wie lange Claude wirklich gebraucht hat: daraus wird der Wert fürs nächste Mal.
  if (one.kind === "done" && open.claude) { const took = toMinutes(now.time) - toMinutes(open.claude.since); if (took >= 1 && took <= 60) next = { ...next, usual: [...book.usual, took].slice(-MEMORY) }; }
  const after = dayOf(next)!, { block } = after.moment, done = (text: string, undo = changesPlan(one)): Carried => ({ ok: true, book: next, text, ...(undo && { undo }) });
  switch (one.kind) {
    case "begin": return done(`Gut, heute ab ${spoken(now.time)}.`);
    case "appointment": {
      const gone = day.blocks.some(({ kind }) => kind === "meeting") && !after.blocks.some(({ kind }) => kind === "meeting"), lunch = (one: Day) => one.blocks.find(({ kind }) => kind === "lunch")?.from, moved = lunch(after) !== lunch(day) && lunch(after);
      return done(`Dein Termin steht, bis ${spoken(one.to)}.${gone ? " Das Meeting fällt für dich dann aus." : moved ? ` Mittag ist danach ${at(moved)}.` : " Den Rest lege ich darum herum."}`);
    }
    case "longer": return done(`Gut, bis ${spoken(block?.to ?? now.time)}.${changed(day, after, now.time)}`);
    case "pause": return done("Gut. Steh auf, ich tu es auch.");
    case "resume": return done("Dann weiter.", false);
    case "reviews": return done("Gut, jetzt die Reviews. Den Fokus holst du danach nach.");
    case "meeting": return done(`Gut, das Meeting geht bis ${spoken(after.blocks.find(({ kind }) => kind === "meeting")?.to ?? now.time)}.`);
    case "finish": return done("Schönen Feierabend!");
    case "hello": return done("");
    case "word": { const quiet = after.blocks.find(({ kind, to }) => kind === "focus" && to > now.time); return done(quiet ? `Gut. Ich sag erst ${at(quiet.to)} wieder etwas.` : "Gut."); }
    case "claude": return done(one.minutes < 8 ? "Steh kurz auf und schau aus dem Fenster." : "Das reicht für ein Review.");
    case "more": return done(`Gut, noch ${inMinutes(one.minutes)}.`);
    case "done": return done("Lies erst in Ruhe, was er gemacht hat.");
    case "try": return done(`Gut, bis ${spoken(plus(now.time, one.minutes))}. Dann fragst du jemanden.`);
    case "solved": return done("Dann schnell, solange es frisch ist.");
    case "hold": return done("Ich halte dir die Stelle frei.");
    case "back": return done(open.hold ? `Da warst du: b${PLACES[open.hold.was].slice(1)}.` : "Dann weiter.");
    case "remind": return done(`Gemerkt. Um ${spoken(one.due)} sag ich es dir.`);
    case "reminded": return done("Gut.");
  }
}

/** Was abends übrig bleibt, geht mit: Nur wer am nächsten Tag auswärts arbeitet, hört davon. */
export function packing({ meals, away, now }: Pick<WorkBook, "meals" | "away" | "now">): string | null {
  if (!away.includes(addDays(now.day, 1))) return null;
  const tonight = mealOn(meals, now.day);
  return tonight && !tonight.leftover && !isAway(tonight.title) ? `Morgen bist du auswärts. Pack dir etwas von heute ein: ${tonight.title}.` : "Morgen bist du auswärts. Pack dir etwas zu essen ein.";
}

export function carry(before: WorkBook, call: WorkCall): Carried {
  const book = tidy(before), { now, times, leave, notes } = book;
  switch (call.do) {
    case "step": return step(book, call.step);
    case "undo": {
      const last = book.steps.findLastIndex(changesPlan);
      return last < 0 ? no("Da gibt es nichts zurückzunehmen.") : { ok: true, book: { ...book, steps: book.steps.filter((_, n) => n !== last) }, text: "Zurückgenommen." };
    }
    case "note": {
      const next = { ...book, notes: { ...notes, [call.what]: call.text && { ...now, text: call.text } } };
      if (!call.text) return { ok: true, book: next, text: "Ist weg." };
      if (call.what === "meeting") return { ok: true, book: next, text: "Liegt bereit. Nach dem Meeting ist es weg." };
      if (call.what === "nachher" || !times) return { ok: true, book: next, text: "Liegt nachher vor dir." };
      const there = nextWorkday(now.day, times, leave);
      return { ok: true, book: next, text: `Liegt ${onDay(there, now.day)} obenauf.` };
    }
    case "times": {
      const checked = checkTimes(call.times);
      return checked.ok ? { ok: true, book: { ...book, times: checked.times }, text: "Gemerkt. So planen wir." } : no(checked.error);
    }
    case "leave": {
      if (!times) return no("Sag mir erst deine Arbeitszeiten.");
      const { from, to, kind, part } = call.leave, next = withLeave(leave, call.leave), year = from.slice(0, 4), cost = costOf(call.leave, times);
      if (kind === "krank") return { ok: true, book: { ...book, leave: next }, text: "Gute Besserung. Ruh dich aus, ich halte den Laden zusammen." };
      if (cost === 0) return no(`${span(from, to)}: Da hast du ohnehin frei.`);
      const left = leftIn(year, next, times);
      if (left !== null && left < 0) return no(`${span(from, to)} ${from === to ? "wäre" : "wären"} ${dayCount(cost)}. Übrig ${leftIn(year, withoutDays(leave, from, to), times) === 1 ? "ist" : "sind"} noch ${dayCount(Math.max(0, leftIn(year, withoutDays(leave, from, to), times)!))}.`);
      const free = stretchOf(from, to, next, times).days;
      return { ok: true, book: { ...book, leave: next }, text: part === "ganz" ? `${span(from, to)}: ${dayCount(cost)} Urlaub, ${dayCount(free)} frei.` : `${span(from, to)}: ${part === "vormittag" ? "Vormittag" : "Nachmittag"} frei.` };
    }
    case "work": return { ok: true, book: { ...book, leave: withoutDays(leave, call.from, call.to) }, text: `${span(call.from, call.to)}: Da arbeitest du wieder.` };
    case "away": {
      if (call.day < now.day) return no("Der Tag ist schon vorbei.");
      const next = { ...book, away: [...new Set([...book.away.filter((day) => day !== call.day), ...(call.on ? [call.day] : [])])].sort() }, when = onDay(call.day, now.day), name = when.charAt(0).toUpperCase() + when.slice(1);
      return { ok: true, book: next, text: call.on ? (call.day === addDays(now.day, 1) ? `Gut. ${packing(next)}` : `Gut, ${when} bist du auswärts.`) : `Gut. ${name} bist du zu Hause.` };
    }
  }
}
