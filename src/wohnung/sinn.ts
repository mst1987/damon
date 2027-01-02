import type { MealStep } from "@/lib/essen-daten";
import type { HobbyStep } from "@/lib/hobby-regeln";
import type { HomeState, RoomName, Slip } from "@/wohnung/vertrag";
import type { Answer, BoardName } from "@/wohnung/worte";

/**
 * Was eine Antwort bedeutet: daraus werden ihr Zeichen und ihre Farbe. Gelesen
 * wird, was sie tut, nicht wie sie heisst; die Worte dürfen sich also ändern.
 * Alles hier ist rein.
 */
export type Sense =
  | "done" | "yes" | "clock" | "day" | "skip" | "routine" | "evening" | "shop" | "fridge" | "meal" | "remove"
  | "talk" | "write" | "list" | "week" | "series" | "look" | "read" | "paper" | "plug" | "next" | "aloud" | "paint" | "dance" | "more" | "idea"
  | "no" | "fine" | "undo" | "back" | "quiet";
/** Fünf Farben und Papier: fertig, andere Zeit, Küche, zeigen und reden, weg, und alles, was nichts anrührt. */
export type Shade = "gut" | "zeit" | "kueche" | "reden" | "weg" | "still";
export type Meaning = { sense: Sense; /** Für die Uhr: So stehen die Zeiger. */ time?: string; /** Für die Uhr: so viele Minuten weiter. */ minutes?: number; /** Für das Kalenderblatt. */ day?: string };

const SHADES: Record<Sense, Shade> = {
  done: "gut", yes: "gut", clock: "zeit", day: "zeit", skip: "zeit", routine: "zeit", evening: "zeit", shop: "kueche", fridge: "kueche", meal: "kueche", remove: "weg",
  talk: "reden", write: "reden", list: "reden", week: "reden", series: "reden", look: "reden", read: "reden", paper: "reden", plug: "reden", next: "reden", aloud: "reden", paint: "reden", dance: "reden", more: "reden", idea: "zeit",
  no: "still", fine: "still", undo: "still", back: "still", quiet: "still",
};
export const SENSES = Object.keys(SHADES) as Sense[];
export const shadeOf = ({ sense }: Meaning): Shade => SHADES[sense];

const BOARDS: Record<BoardName, Sense> = { liste: "list", fach: "fridge", monatK: "day", woche: "week", schirm: "series" };
const ROOMS: Record<RoomName, Sense> = { kueche: "shop", heute: "day", arbeit: "talk", gaming: "series", post: "talk", projekte: "talk" };
const MEALS: Record<MealStep["kind"], Sense> = { set: "yes", week: "yes", leftover: "yes", clear: "remove", swap: "day", no: "no", later: "no", asked: "no", avoid: "remove", allow: "undo", why: "more", which: "more", stock: "done", list: "shop", ingredient: "write", say: "write" };
/** Welcher Sport, zeigt kein Zeichen gut; die Balken sagen: davon gibt es dann eine Serie. */
function hobbyMeaning(step: HobbyStep): Meaning {
  const often = "weekly" in step && step.weekly !== undefined ? (step.weekly > 0 ? "routine" : "fine") : null;
  switch (step.kind) {
    case "sport": return { sense: often ?? (step.of ? "series" : "next") };
    case "nosport": case "pass": return { sense: step.later ? "skip" : "no" };
    case "try": return step.day ? { sense: "day", day: step.day } : { sense: "yes" };
    case "verdict": return { sense: often ?? ({ gern: "yes", okay: "fine", nichts: "no", verpasst: "skip" } as const)[step.word] };
  }
}
const PAGES: readonly [start: string, sense: Sense][] = [["/liste", "list"], ["/abend", "evening"], ["/routinen", "routine"], ["/verbindungen", "plug"], ["/einkauf", "shop"], ["/chat", "talk"], ["http", "read"]];

/** Tut diese Antwort etwas, das man auch lassen kann? */
const acts = (answer: Answer) => ("call" in answer ? !["remove", "reopen", "undo"].includes(answer.call.do) : "then" in answer && (answer.then.act === "picture" || answer.then.act === "pay"));

/** `beside` sind alle Antworten, die zugleich dastehen: „zu“ neben „erledigt“ heisst Nein, allein heisst es „gut so“. */
export function meaningOf(answer: Answer, beside: readonly Answer[] = []): Meaning {
  if ("close" in answer) return { sense: beside.some(acts) ? "no" : "fine" };
  if ("ask" in answer) return { sense: "talk" };
  if ("room" in answer) return { sense: ROOMS[answer.room] };
  if ("meals" in answer) return { sense: answer.meals.view === "schrank" ? "fridge" : answer.meals.view === "nicht" ? "list" : "meal" };
  if ("href" in answer) return { sense: PAGES.find(([start]) => answer.href.startsWith(start))?.[1] ?? "look" };
  if ("call" in answer) {
    const { call } = answer;
    switch (call.do) {
      case "complete": case "clearCart": return { sense: "done" };
      case "reopen": case "undo": return { sense: "undo" };
      case "later": return { sense: "clock", minutes: call.minutes };
      case "schedule": return { sense: "clock", time: call.time };
      case "move": return { sense: "day", day: call.day };
      case "area": return { sense: "next" };
      case "skip": return { sense: "skip" };
      case "remove": return { sense: "remove" };
      case "write": return { sense: call.room === "kueche" ? "shop" : "write" };
      case "routine": return call.fields.time ? { sense: "clock", time: call.fields.time } : { sense: "routine" };
      case "cart": return { sense: call.cart ? "shop" : "undo" };
      case "suggestion": case "idea": return { sense: call.yes ? "yes" : "no" };
      case "closeDay": return { sense: call.closed ? "evening" : "undo" };
      case "meal": return { sense: MEALS[call.step.kind] };
      case "hobby": return hobbyMeaning(call.step);
    }
  }
  const { then } = answer;
  switch (then.act) {
    case "back": return { sense: "back" };
    case "board": return { sense: BOARDS[then.board] };
    case "show": return { sense: "look" };
    case "spot": return { sense: "next" };
    case "type": return { sense: "write" };
    case "news": return { sense: ({ next: "next", more: "read", whole: "paper", aloud: "aloud", quiet: "quiet", stop: "no" } as const)[then.step] };
    case "dance": return { sense: "dance" };
    case "picture": return { sense: "paint" };
    case "shop": return { sense: "shop" };
    case "work": return { sense: "look" };
    case "aisle": return { sense: "next" };
    case "pay": return { sense: "done" };
    case "plan": return { sense: then.what === "andere" ? "next" : "day" };
    case "say": {
      // Führt der nächste Satz nur zu Uhrzeiten oder nur zu Tagen, zeigt das schon diese Antwort.
      const kinds = new Set(then.line.answers.filter((one) => !("close" in one)).map((one) => meaningOf(one).sense));
      if (kinds.size === 1 && (kinds.has("day") || kinds.has("clock"))) return { sense: kinds.has("day") ? "day" : "clock" };
      return { sense: [...kinds].every((kind) => kind === "clock" || kind === "routine") && kinds.size > 0 ? "routine" : "more" };
    }
  }
}

/** Das Fach einer Meldung. Es steht in ihrer Adresse, so wie die Redaktion sie einsortiert hat. */
export type Beat = "paper" | "world" | "money" | "sport" | "science" | "weather" | "near";
const BEATS: readonly [Beat, RegExp][] = [["world", /\/(ausland|europa|amerika|asien|afrika|ozeanien)\//], ["money", /\/wirtschaft\//], ["sport", /\/sport\/|sportschau/], ["science", /\/wissen\//], ["weather", /\/wetter\//], ["near", /wdr\.de\/nrw\//]];
export const beatOf = (href: string): Beat => BEATS.find(([, pattern]) => pattern.test(href))?.[0] ?? "paper";

/** Die Hauptantwort steht vorn und bringt die Sache zu Ende. Wo man nur wählt, etwa zwischen drei Gerichten, gibt es keine. */
export const leads = (answers: readonly Answer[]): boolean => answers.length > 0 && answers.filter((one) => "picture" in one && one.picture).length < 2 && ["done", "yes", "paint"].includes(meaningOf(answers[0], answers).sense);

/** Welche Zettel eine Antwort meint. Was erst im nächsten Satz kommt, zählt nicht. */
function idsIn(answer: Answer): readonly string[] {
  if ("then" in answer) return answer.then.act === "show" ? [answer.then.id] : [];
  if (!("call" in answer)) return [];
  const { call } = answer;
  if (call.do !== "undo") return "id" in call && typeof call.id === "string" ? [call.id] : [];
  const { undo } = call;
  switch (undo.was) {
    case "aufgabe": case "aufgabe-weg": return [`damon:${undo.id}`];
    case "haushalt-offen": case "haushalt-termin": case "haushalt-zeit": return [`haushalt:${undo.id}`];
    case "routine": return [`routine:${undo.id}`];
    case "wagen": return undo.ids.map((id) => `ware:${id}`);
    default: return [];
  }
}
/** Worum es gerade geht: der eine Zettel, von dem alle Antworten handeln, oder ein Einfall von ihm. */
export function topicOf(answers: readonly Answer[], { today, calendar, shopping, routines }: Pick<HomeState, "today" | "calendar" | "shopping" | "routines">): Slip | "idea" | null {
  const ids = new Set(answers.flatMap(idsIn)), [id] = ids;
  if (ids.size === 1) for (const slips of [today, shopping.open, shopping.cart, routines, ...calendar.map((entry) => entry.slips)]) { const slip = slips.find((one) => one.id === id); if (slip) return slip; }
  return ids.size === 0 && answers.some((answer) => "call" in answer && (answer.call.do === "suggestion" || answer.call.do === "idea" || (answer.call.do === "hobby" && (answer.call.step.kind === "try" || answer.call.step.kind === "pass")))) ? "idea" : null;
}
