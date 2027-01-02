import { PLACES, type NoteKind, type Place, type WorkBook, type WorkCall } from "@/lib/arbeit-daten";
import { shortDate } from "@/lib/arbeit-jahr";
import { canStep, dayOf, inMinutes, onDay, openOf, packing, usualOf, type Day, type Open } from "@/lib/arbeit-schritte";
import { BLOCK_NAMES, calmLeft, nextWorkday, plus, spoken, type BlockKind } from "@/lib/arbeitstag";
import { mealOn } from "@/lib/essen-antworten";
import { toMinutes } from "@/lib/zeit";
import type { Meaning } from "@/wohnung/sinn";

/**
 * Was Damon bei der Arbeit sagt und zeigt: die Karte mit der Restzeit, sein
 * Satz, die Antworten dazu. Er meldet sich nur an den Rändern der Blöcke. Mitten
 * im Fokus schweigt er, dann liegen nur die drei Tasten da. Alles rein.
 */

/** Worüber gerade gesprochen wird. Das merkt sich nur der Browser; ohne das gilt, was die Uhr sagt. */
export type Turn =
  | { at: "more" }
  /** Ein Termin: wann er anfängt, dann bis wann. */ | { at: "when" } | { at: "until"; from: string }
  | { at: "word" } | { at: "write"; what: "word" | NoteKind }
  /** Jemand braucht ihn: Kann es warten? Und wo war er gerade? */ | { at: "needed" } | { at: "where" }
  /** Es hängt. */ | { at: "stuck" } | { at: "asked" } | { at: "waiting" }
  | { at: "tomorrow" };
export type Reply = {
  label: string; sign: Meaning;
  /** Das Naheliegende. */ main?: true;
  call?: WorkCall;
  /** Danach geht das Gespräch hier weiter. Ohne das ist es zu Ende. */ turn?: Turn;
  /** Diese Frage stellt er heute nicht noch einmal. */ hush?: string;
};
export type Card = {
  /** Die grosse Zahl, oder ein Wort. Fehlt sie, trägt der Satz die Karte. */ big?: string; unit?: string; name: string; then?: string;
  /** Ein Satz von ihm selbst, und wann er ihn schrieb. */ note?: { by: string; text: string };
  /** Gelb läuft, hell wartet. */ tone: "jetzt" | "zettel" | "ruhig";
  /** Antippen heisst: länger, kürzer, Stichwort. */ opens?: true;
};
export type Field = { what: "word" | NoteKind; max: number; label: string };
/** Was Damon dabei tut, damit er im Zimmer dasselbe macht wie der Plan. */
export type Doing = "zeigt" | "tippt" | "steht" | "liest" | "isst" | "spricht" | "hoert" | "ordnet" | "haelt" | "weg";
export type Scene = { say: string | null; card: Card | null; replies: readonly Reply[]; field?: Field; /** Die drei Tasten liegen da. */ tools: boolean; doing: Doing };

const CAREFUL = "Keine Kundennamen, kein Code.";
const DOING: Record<BlockKind, Doing> = { start: "zeigt", focus: "tippt", pause: "steht", reviews: "liest", lunch: "isst", buffer: "steht", meeting: "spricht", appointment: "ordnet", small: "ordnet", close: "ordnet" };
const WORKING: readonly BlockKind[] = ["start", "focus", "reviews", "small", "buffer"];
/** So lange vor und nach einem Wechsel meldet er sich. */
const SOON = 5, FRESH = 20;

const step = (one: Extract<WorkCall, { do: "step" }>["step"]): WorkCall => ({ do: "step", step: one });
const count = (minutes: number): Pick<Card, "big" | "unit"> => ({ big: String(minutes), unit: minutes === 1 ? "Minute" : "Minuten" });
const plain = (label: string, turn?: Turn): Reply => ({ label, sign: { sense: "back" }, ...(turn && { turn }) });
const greeting = (time: string) => (time < "11:00" ? "Morgen!" : "Hallo!");
const wordsToday = ({ steps }: WorkBook) => [...new Set(steps.flatMap((one) => (one.kind === "word" && one.text ? [one.text] : [])).reverse())];

/** „Um 10:30 Pause“ */
export const thenText = ({ next }: Day["moment"], end: string): string => (next ? `Um ${spoken(next.from)} ${BLOCK_NAMES[next.kind]}` : `Feierabend um ${spoken(end)}`);
function cardOf({ moment, blocks }: Day, open: Open): Card | null {
  const { block, left } = moment; if (!block) return null;
  return { ...count(calmLeft(left)), name: block.kind === "focus" && open.word ? open.word : BLOCK_NAMES[block.kind], then: thenText(moment, blocks.at(-1)!.to), tone: "jetzt", ...(WORKING.includes(block.kind) && { opens: true as const }) };
}

/** Was ausserhalb der Arbeitszeit an der Tür steht. Von Arbeit spricht er dann nicht. */
export function restSign(book: WorkBook, day: Day): Card {
  const { kind, moment } = day, { now, times, leave } = book;
  if (!kind.works) return { name: kind.why === "feiertag" ? kind.name : { wochenende: "Wochenende", urlaub: "Urlaub", krank: "Gute Besserung" }[kind.why], then: kind.until === now.day ? "Heute ist frei." : `Frei bis ${shortDate(kind.until)}.`, tone: "ruhig" };
  if (moment.phase === "vorher") return { name: "Noch zu", then: `Um ${spoken(day.blocks[0].from)} geht es los.`, tone: "ruhig" };
  return { name: "Feierabend", then: `Bis ${onDay(nextWorkday(now.day, times!, leave), now.day).replace(/^am /, "")}.`, tone: "ruhig" };
}

/** Die nächsten halben Stunden, zu denen ein Termin anfangen könnte. */
function starts(time: string, end: string): string[] {
  const first = (Math.floor(toMinutes(time) / 30) + 1) * 30;
  return Array.from({ length: 24 }, (_, n) => plus("00:00", first + n * 30)).filter((one) => one <= plus(end, -30));
}
/** Bis dahin kann etwas warten, das nicht brennt: bis zur nächsten Pause. */
export function waitUntil({ blocks, moment: { index, block } }: Day): string | null {
  if (!block) return null;
  const rest = blocks.slice(index + 1).find(({ kind }) => kind !== "focus" && kind !== "meeting" && kind !== "appointment");
  return rest?.from ?? null;
}

function talk(book: WorkBook, day: Day, open: Open, turn: Turn, card: Card): Scene {
  const { now } = book, { block } = day.moment, doing = DOING[block!.kind], scene = (say: string, replies: readonly Reply[], rest: Partial<Scene> = {}): Scene => ({ say, card, replies, tools: false, doing, ...rest });
  const can = (one: Parameters<typeof canStep>[1]) => canStep(book, one), end = day.blocks.at(-1)!.to;
  switch (turn.at) {
    case "more": {
      const meeting = day.blocks.find(({ kind, to }) => kind === "meeting" && to <= now.time && toMinutes(now.time) - toMinutes(to) <= FRESH);
      return scene("Was soll ich ändern?", [
        ...(meeting ? [{ label: "Meeting läuft noch", sign: { sense: "talk" as const }, main: true as const, call: step({ kind: "meeting", minutes: Math.max(5, Math.min(240, toMinutes(now.time) + 15 - toMinutes(meeting.from))) }) }] : []),
        ...(can({ kind: "longer", minutes: 15 }) ? [{ label: "15 Minuten länger", sign: { sense: "clock" as const, minutes: 15 }, ...(!meeting && { main: true as const }), call: step({ kind: "longer", minutes: 15 }) }] : []),
        ...(can({ kind: "pause", minutes: 10 }) ? [{ label: "Jetzt Pause", sign: { sense: "evening" as const }, call: step({ kind: "pause", minutes: 10 }) }] : []),
        ...(can({ kind: "reviews" }) ? [{ label: "Reviews vorziehen", sign: { sense: "read" as const }, call: step({ kind: "reviews" }) }] : []),
        { label: "Ich hab einen Termin", sign: { sense: "day" }, turn: { at: "when" } },
        ...(block!.kind === "focus" ? [{ label: open.word ? "Anderes Stichwort" : "Stichwort geben", sign: { sense: "write" as const }, turn: { at: "word" as const } }] : []),
        plain("Alles lassen"),
      ]);
    }
    case "when": return scene("Wann fängt er an?", [{ label: "Jetzt", sign: { sense: "talk" }, main: true, turn: { at: "until", from: now.time } }, ...starts(now.time, end).map((from): Reply => ({ label: `Um ${spoken(from)}`, sign: { sense: "clock", time: from }, turn: { at: "until", from } })), plain("Doch kein Termin")]);
    case "until": {
      // „Bis 9:30“ statt „bis 9:22“: Termine enden auf der halben Stunde.
      const ends = (turn.from === now.time ? starts(plus(turn.from, 10), plus(end, 30)) : [30, 60, 90, 120].map((more) => plus(turn.from, more))).filter((to) => to <= end && to >= plus(now.time, 5)).slice(0, 4);
      return scene("Bis wann?", [...ends.map((to): Reply => ({ label: `Bis ${spoken(to)}`, sign: { sense: "clock", time: to }, call: step({ kind: "appointment", from: turn.from, to }) })), plain("Zurück", { at: "when" })]);
    }
    case "word": return scene("Magst du dem Block ein Stichwort geben?", [...wordsToday(book).slice(0, 2).map((text, n): Reply => ({ label: text, sign: { sense: "write" }, ...(n === 0 && { main: true as const }), call: step({ kind: "word", text }) })), { label: wordsToday(book).length > 0 ? "Ein anderes" : "Selbst schreiben", sign: { sense: "write" }, turn: { at: "write", what: "word" } }, { label: "Ohne", sign: { sense: "no" }, call: step({ kind: "word", text: null }) }]);
    case "write": {
      const { what } = turn;
      return scene(what === "word" ? `Nur ein Stichwort. ${CAREFUL}` : what === "meeting" ? `Ein paar Stichworte. ${CAREFUL}` : `Ein Satz reicht. ${CAREFUL}`, [plain("Zurück", what === "word" ? { at: "word" } : what === "morgen" ? { at: "tomorrow" } : undefined)], { field: { what, max: what === "word" ? 40 : 140, label: { word: "Stichwort", morgen: "Satz für morgen", nachher: "Satz für nachher", meeting: "Stichworte fürs Meeting" }[what] } });
    }
    case "needed": {
      const until = waitUntil(day);
      return until === null ? { ...talk(book, day, open, { at: "where" }, card) } : scene(`Kann das bis ${spoken(until)} warten?`, [{ label: `Ja, um ${spoken(until)}`, sign: { sense: "clock", time: until }, main: true, call: step({ kind: "remind", due: until }) }, { label: "Nein, jetzt", sign: { sense: "next" }, turn: { at: "where" } }], { doing: "hoert" });
    }
    case "where": return scene("Geh ruhig. Wo warst du gerade?", (Object.keys(PLACES) as Place[]).map((was, n): Reply => ({ label: PLACES[was], sign: { sense: (["write", "look", "idea"] as const)[n] }, call: step({ kind: "hold", was }) })), { doing: "hoert" });
    case "stuck": return scene("Erzähl es mir laut: Was soll passieren, und was passiert? Ich höre nur zu.", [
      { label: "Ich hab’s", sign: { sense: "idea" }, main: true, call: step({ kind: "solved" }) }, { label: "Noch 15 Minuten", sign: { sense: "clock", minutes: 15 }, call: step({ kind: "try", minutes: 15 }) }, { label: "Ich frage jemanden", sign: { sense: "talk" }, turn: { at: "asked" } },
    ], { doing: "hoert" });
    case "asked": return scene("Schreib die Frage erst in einem Satz auf. Oft ist das schon die Antwort.", [{ label: "Ich hab’s", sign: { sense: "idea" }, call: step({ kind: "solved" }) }, { label: "Gefragt", sign: { sense: "yes" }, main: true, turn: { at: "waiting" } }], { doing: "hoert" });
    case "waiting": return can({ kind: "reviews" })
      ? scene("Gut. Sollen wir die Reviews vorziehen, bis eine Antwort kommt?", [{ label: "Ja, vorziehen", sign: { sense: "read" }, main: true, call: step({ kind: "reviews" }) }, { label: "Nein, weiter so", sign: { sense: "no" } }])
      : scene("Gut. Nimm dir solange etwas Kleines vor.", [{ label: "Mach ich", sign: { sense: "yes" }, main: true }]);
    case "tomorrow": {
      const word = open.word, next = (text: string, main = false): Reply => ({ label: text, sign: { sense: main ? "write" : "clock" }, ...(main && { main: true as const }), call: { do: "note", what: "morgen", text } });
      return scene(`Wo geht es ${onDay(nextWorkday(now.day, book.times!, book.leave), now.day)} weiter?`, [next(word ? `Weiter mit ${word}` : "Weiter testen", true), next("Auf Antwort warten"), { label: "Selbst schreiben", sign: { sense: "talk" }, turn: { at: "write", what: "morgen" } }]);
    }
  }
}

/** Was jetzt dran ist. `hushed`: Diese Fragen hat er heute schon weggetippt. */
export function sceneOf(book: WorkBook, turn: Turn | null = null, hushed: readonly string[] = []): Scene | null {
  const day = dayOf(book); if (!day) return null;
  const { kind, moment, blocks } = day, { now, notes, steps } = book;
  if (!kind.works || moment.phase !== "arbeit") return { say: null, card: restSign(book, day), replies: [], tools: false, doing: "weg" };
  const block = moment.block!, open = openOf(book, day), card = cardOf(day, open)!, doing = DOING[block.kind], { left, since, next, index } = moment;
  const scene = (say: string | null, replies: readonly Reply[] = [], rest: Partial<Scene> = {}): Scene => ({ say, card, replies, tools: false, doing, ...rest });
  if (turn) return talk(book, day, open, turn, card);

  // --- Was offen ist, geht vor ---
  const ranFrom = blocks[0].from, late = !open.hello && steps.length === 0 && toMinutes(now.time) - toMinutes(ranFrom) >= 30 && !blocks.slice(0, index + 1).some(({ kind: one }) => one === "lunch" || one === "meeting");
  const mine = notes.morgen && notes.morgen.day < now.day && !open.hello ? notes.morgen : null;
  const meets: Reply = { label: "Ich hab einen Termin", sign: { sense: "day" }, turn: { at: "when" } };
  if (late && canStep(book, { kind: "begin" })) return scene(`${greeting(now.time)} Fängst du gerade erst an?`, [{ label: "Ja, gerade erst", sign: { sense: "yes" }, main: true, call: step({ kind: "begin" }) }, { label: "Nein, bin schon dabei", sign: { sense: "no" }, call: step({ kind: "hello" }) }], { doing: "zeigt" });
  if (open.hold) return scene("Ich halte dir die Stelle frei.", [{ label: "Bin zurück", sign: { sense: "yes" }, main: true, call: step({ kind: "back" }) }], { card: { big: "Halt", name: `Du warst b${PLACES[open.hold.was].slice(1)}`, then: thenText(moment, blocks.at(-1)!.to), tone: "jetzt" }, doing: "haelt" });
  if (open.due && now.time >= open.due) return scene("Da wollte vorhin noch jemand etwas von dir.", [{ label: "Kümmere mich", sign: { sense: "yes" }, main: true, call: step({ kind: "reminded" }) }], { doing: "zeigt" });
  if (open.claude) {
    const rest = toMinutes(open.claude.until) - toMinutes(now.time), ready: Reply = { label: rest > 0 ? "Claude ist fertig" : "Ja, ist fertig", sign: { sense: "yes" }, main: true, call: step({ kind: "done" }) }, more: Reply = { label: "Dauert länger", sign: { sense: "clock", minutes: 10 }, call: step({ kind: "more", minutes: rest > 0 ? Math.min(60, rest + 5) : usualOf(book.usual) }) };
    return rest > 0 ? scene(rest >= 8 ? "Das reicht für ein Review." : "Steh kurz auf und schau aus dem Fenster.", [ready, more], { card: { ...count(rest), name: "Claude arbeitet", then: rest >= 8 ? "Zeit für ein Review" : "Du hast Pause", tone: "jetzt" }, doing: rest >= 8 ? "liest" : "steht" })
      : scene("Ist Claude fertig?", [ready, more], { doing: "zeigt" });
  }
  if (open.trying) {
    const rest = toMinutes(open.trying.until) - toMinutes(now.time), got: Reply = { label: "Ich hab’s", sign: { sense: "idea" }, main: true, call: step({ kind: "solved" }) }, ask: Reply = { label: "Ich frage jemanden", sign: { sense: "talk" }, turn: { at: "asked" } };
    return rest > 0 ? scene(null, [got, ask], { card: { ...count(rest), name: "Letzter Versuch", then: "Dann fragst du", tone: "jetzt" } }) : scene("Die Zeit ist um. Hast du es?", [got, ask], { doing: "hoert" });
  }
  if (mine && block.kind !== "close") return scene(`${greeting(now.time)} Das hast du dir hingelegt.`, [{ label: "Los geht’s", sign: { sense: "yes" }, main: true, call: step({ kind: "hello" }), ...(block.kind !== "lunch" && { turn: { at: "word" as const } }) }, meets], { card: { name: "", note: { by: `Von dir, ${onDay(mine.day, now.day).replace(/^am /, "")} um ${spoken(mine.time)}`, text: mine.text }, tone: "zettel" }, doing: "zeigt" });

  // --- Die Ränder der Blöcke ---
  const asks = (key: string) => !hushed.includes(`${key} ${now.day}`), never = (key: string) => `${key} ${now.day}`;
  const lunchNext = next?.kind === "lunch" && left <= SOON && !notes.nachher && asks("nachher"), toMeeting = blocks.find(({ kind: one, from }) => one === "meeting" && from > now.time), gap = toMeeting ? toMinutes(toMeeting.from) - toMinutes(now.time) : Infinity;
  const noteCard = (by: string, text: string): Card => ({ name: "", note: { by, text }, tone: "zettel" });
  if (lunchNext) return scene("Gleich Mittag. Wo steigst du nachher wieder ein?", [...(Object.keys(PLACES) as Place[]).map((was, n): Reply => ({ label: PLACES[was], sign: { sense: (["write", "look", "idea"] as const)[n] }, call: { do: "note", what: "nachher", text: PLACES[was] } })), { label: "Selbst schreiben", sign: { sense: "talk" }, turn: { at: "write", what: "nachher" } }, { label: "Weiss ich so", sign: { sense: "no" }, hush: never("nachher") }]);
  if (block.kind !== "lunch" && gap <= (block.kind === "buffer" ? 30 : 10)) {
    if (notes.meeting) return scene(null, [{ label: "Ändern", sign: { sense: "write" }, turn: { at: "write", what: "meeting" } }], { card: { ...noteCard(`In ${inMinutes(gap)} im Meeting`, notes.meeting.text) }, doing: "steht" });
    if (asks("meeting")) return scene("Fang nichts Großes an. Was erzählst du gleich im Meeting?", [{ label: "Stichworte schreiben", sign: { sense: "write" }, main: true, turn: { at: "write", what: "meeting" } }, { label: "Weiss ich so", sign: { sense: "no" }, hush: never("meeting") }], { card: { ...count(gap), name: block.kind === "buffer" ? "Luft" : card.name, then: `Um ${spoken(toMeeting!.from)} Meeting`, tone: "jetzt" } });
  }
  const noon = blocks.find(({ kind: one }) => one === "lunch");
  if (notes.nachher && noon && now.time >= noon.to && notes.nachher.time < noon.to && (block.kind === "focus" || block.kind === "reviews") && since <= FRESH) return scene("Da warst du:", [{ label: "Weiter geht’s", sign: { sense: "yes" }, main: true, call: { do: "note", what: "nachher", text: null } }], { card: noteCard(`Von dir, um ${spoken(notes.nachher.time)}`, notes.nachher.text), doing: "zeigt" });

  switch (block.kind) {
    case "start": return open.hello ? scene(null, [], { tools: true }) : scene(`${greeting(now.time)} So sieht dein Tag aus.`, [{ label: "Los geht’s", sign: { sense: "yes" }, main: true, call: step({ kind: "hello" }), turn: { at: "word" } }, meets]);
    case "pause": return scene(since < 3 ? "Pause. Steh auf, ich tu es auch." : null, [{ label: "Bin zurück", sign: { sense: "yes" }, main: true, call: step({ kind: "resume" }) }, ...(canStep(book, { kind: "longer", minutes: 5 }) ? [{ label: "Noch 5 Minuten", sign: { sense: "clock" as const, minutes: 5 }, call: step({ kind: "longer", minutes: 5 }) }] : [])]);
    case "lunch": { const meal = mealOn(book.meals, now.day), out = book.away.includes(now.day); return scene(since < FRESH ? (out || !meal ? "Mittag! Lass den Rechner kurz allein." : `Mittag! ${meal.leftover ? "Die Reste müssen nur warm werden" : `Heute gibt es ${meal.title}`}.`) : null, canStep(book, { kind: "longer", minutes: 15 }) ? [{ label: "15 Minuten länger", sign: { sense: "clock", minutes: 15 }, call: step({ kind: "longer", minutes: 15 }) }] : []); }
    case "meeting": { const longer: Reply = { label: "Dauert länger", sign: { sense: "clock", minutes: 15 }, call: step({ kind: "meeting", minutes: toMinutes(block.to) - toMinutes(block.from) + 15 }) }; return scene(null, canStep(book, { kind: "meeting", minutes: toMinutes(block.to) - toMinutes(block.from) + 15 }) ? [longer] : [], notes.meeting ? { card: noteCard(`Meeting bis ${spoken(block.to)}`, notes.meeting.text) } : {}); }
    case "appointment": return scene(null);
    case "reviews": return scene(since < SOON ? "Jetzt die Reviews. Fang mit dem an, auf das jemand wartet." : null, [], { tools: true });
    case "small": return scene(since < SOON ? "Jetzt der Kleinkram. Nur was kurz ist, nichts Neues mehr." : null, [], { tools: true });
    case "close": {
      if (notes.morgen?.day !== now.day && asks("morgen")) { const { say, replies } = talk(book, day, open, { at: "tomorrow" }, card); return scene(say, replies); }
      const pack = packing(book);
      return scene(pack ?? "Für heute ist alles gut.", [{ label: "Schon jetzt Schluss", sign: { sense: "evening" }, main: true, call: step({ kind: "finish" }) }, { label: "Satz ändern", sign: { sense: "write" }, turn: { at: "write", what: "morgen" } }]);
    }
    default: return scene(null, [], { tools: true });
  }
}

/** Die drei Tasten. Die erste wirkt sofort, die beiden anderen fragen nach. */
export type Tool = { key: "claude" | "stuck" | "needed"; label: string; call?: WorkCall; turn?: Turn };
export const toolsFor = ({ usual }: Pick<WorkBook, "usual">): readonly Tool[] => [
  { key: "claude", label: "Claude arbeitet", call: step({ kind: "claude", minutes: usualOf(usual) }) },
  { key: "stuck", label: "Ich hänge fest", turn: { at: "stuck" } },
  { key: "needed", label: "Werde gebraucht", turn: { at: "needed" } },
];
/** Aus dem Feld wird der Aufruf. */
export const written = (what: Field["what"], text: string): WorkCall => (what === "word" ? step({ kind: "word", text }) : { do: "note", what, text });
