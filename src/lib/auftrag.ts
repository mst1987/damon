import "server-only";

import { parseArticles } from "@/lib/artikel";
import * as aufgaben from "@/lib/aufgaben";
import { isArea, type Area } from "@/lib/bereich";
import { checkRoutine, checkTask } from "@/lib/eingabe";
import { carryOutMeal } from "@/lib/essen-auftrag";
import { parseMealStep } from "@/lib/essen-daten";
import * as handeln from "@/lib/handeln";
import type { Outcome } from "@/lib/handeln";
import { loadToday } from "@/lib/heute";
import { carryOutHobby, hobbyTitle } from "@/lib/hobby";
import { parseHobbyStep } from "@/lib/hobby-regeln";
import { isRoom } from "@/lib/raeume";
import { understand } from "@/lib/verstehen";
import { addDays, isDay, isTime, nowLocal, relativeDay } from "@/lib/zeit";
import { parseUndo } from "@/lib/zurueck";
import type { Call, Reply, Said } from "@/wohnung/vertrag";

/**
 * Was die gezeichnete Wohnung auslöst (`Call` in `wohnung/vertrag.ts`). Hier
 * wird nur geprüft, verteilt und in einen Satz gefasst; getan wird es in
 * `handeln.ts`. Gelöscht wird erst nach einer Rückfrage: Die erste Antwort auf
 * „remove“ ist eine Frage, und nur ihr „Ja“ trägt `sure`.
 */

const SOURCES = ["damon", "haushalt", "ware", "routine", "hobby"] as const;
type Target = { source: (typeof SOURCES)[number]; id: string };
type Simple = "complete" | "reopen" | "skip";
type Removal = { do: "remove"; id: string; sure?: boolean };
/** `Call`, nur dass „remove“ weiss, ob schon gefragt wurde. */
type Order = Exclude<Call, { do: Simple | "remove" }> | { do: Simple; id: string } | Removal;

const MAX_TEXT = 2000;
const UNKNOWN = "Das habe ich nicht verstanden.";
const GONE = "Das hängt hier nicht mehr.";

// --- Prüfen ------------------------------------------------------------------

const text = (value: unknown, max = 200): value is string => typeof value === "string" && value.trim() !== "" && value.length <= max;

/** Der Aufruf kommt aus dem Browser; der Typ ist dort nur ein Versprechen. */
export function parseCall(value: unknown): Order | null {
  if (typeof value !== "object" || value === null) return null;
  const call = value as Record<string, unknown>;
  const { id, day, time, minutes, room, yes, key } = call;
  switch (call.do) {
    case "complete":
    case "reopen":
    case "skip":
      return text(id) ? { do: call.do, id } : null;
    case "remove":
      return text(id) ? { do: "remove", id, sure: call.sure === true } : null;
    case "later":
      return text(id) && typeof minutes === "number" && Number.isFinite(minutes)
        ? { do: "later", id, minutes: Math.min(Math.max(Math.round(minutes), 5), 600) }
        : null;
    case "schedule":
      return text(id) && typeof time === "string" && isTime(time) ? { do: "schedule", id, time } : null;
    case "move":
      return text(id) && typeof day === "string" && isDay(day) ? { do: "move", id, day } : null;
    case "area":
      return text(id) && isArea(call.area) ? { do: "area", id, area: call.area } : null;
    case "write":
      if (!isRoom(room) || !text(call.text, MAX_TEXT)) return null;
      if (day === undefined || day === null) return { do: "write", room, text: call.text };
      return typeof day === "string" && isDay(day) ? { do: "write", room, text: call.text, day } : null;
    case "routine": {
      // Was daran fehlt, sagt `checkRoutine` beim Ausführen in einem Satz.
      const { title, days, time: at } = (call.fields ?? {}) as Record<string, unknown>;
      const word = (entry: unknown) => (typeof entry === "string" ? entry : "");
      return { do: "routine", fields: { title: word(title), days: word(days), time: word(at) || null }, ...(isArea(call.area) && { area: call.area }) };
    }
    case "cart":
      return text(id) && typeof call.cart === "boolean" ? { do: "cart", id, cart: call.cart } : null;
    case "clearCart":
      return { do: "clearCart" };
    case "suggestion":
      return text(key, 400) && typeof yes === "boolean" ? { do: "suggestion", key, yes, time: typeof time === "string" ? time : "" } : null;
    case "idea":
      return Number.isInteger(id) && typeof yes === "boolean" ? { do: "idea", id: id as number, yes } : null;
    case "closeDay":
      return typeof call.closed === "boolean" ? { do: "closeDay", closed: call.closed } : null;
    case "meal": {
      const step = parseMealStep(call.step);
      return step && { do: "meal", step };
    }
    case "hobby": {
      const step = parseHobbyStep(call.step);
      return step && { do: "hobby", step };
    }
    case "undo": {
      const undo = parseUndo(call.undo);
      return undo && { do: "undo", undo };
    }
    default:
      return null;
  }
}

function targetOf(slip: string): Target | null {
  const at = slip.indexOf(":");
  const source = SOURCES.find((name) => name === slip.slice(0, at));
  return source && slip.length > at + 1 ? { source, id: slip.slice(at + 1) } : null;
}

// --- Antworten ---------------------------------------------------------------

const no = (sentence: string, replies?: readonly Reply[]): Said => ({ ok: false, text: sentence, ...(replies && { replies }) });

/** Aus der knappen Meldung wird etwas, das Damon sagen kann. */
function say(outcome: Outcome, lead = ""): Said {
  if (!outcome.ok) return no(outcome.error);
  const sentence = `${lead}${outcome.text}`;
  return { ok: true, text: /[.!?…]$/.test(sentence) ? sentence : `${sentence}.`, ...(outcome.undo && { undo: outcome.undo }) };
}

const sure = (slip: string): Removal => ({ do: "remove", id: slip, sure: true });

/** Die Rückfrage vor dem Löschen. */
async function question(target: Target, slip: string): Promise<Said> {
  const [words, yes] = await wording(target);
  if (!words) return no(GONE);
  return { ok: true, text: words, replies: [{ label: yes, call: sure(slip) }, { label: "Nein, lass", close: true }] };
}

async function wording({ source, id }: Target): Promise<[string | null, string]> {
  if (source === "damon") {
    const title = aufgaben.taskById(id)?.title;
    return [title ? `Soll „${title}“ wirklich weg?` : null, "Ja, streichen"];
  }
  if (source === "routine") {
    const title = aufgaben.listRoutines().find((routine) => routine.id === id)?.title;
    return [title ? `Soll ich die Routine „${title}“ beenden? Was du geschafft hast, bleibt stehen.` : null, "Ja, beenden"];
  }
  if (source === "hobby") {
    const title = hobbyTitle(id);
    return [title ? `Soll „${title}“ aus dem Regal? Was du geschafft hast, bleibt stehen.` : null, "Ja, herausnehmen"];
  }
  const { household, shared } = await loadToday();
  if (source === "haushalt") {
    const title = shared.find((item) => item.id === id)?.title;
    return [title ? `Soll „${title}“ wirklich weg? Das gilt dann auch im Haushaltshilfer.` : null, "Ja, weg damit"];
  }
  const articles = household.status === "da" ? [...household.data.shopping, ...household.data.cart] : [];
  const name = articles.find((article) => article.id === id)?.name;
  return [name ? `Soll „${name}“ von der Liste?` : null, "Ja, runter damit"];
}

const remove = ({ source, id }: Target) =>
  source === "hobby" ? handeln.dropHobby(id) : source === "ware" ? handeln.removeArticles([id]) : source === "routine" ? handeln.endRoutine(id) : handeln.skip(source, id);

// --- Ausführen ---------------------------------------------------------------

/** Was man hier aufschreibt, gehört auch hierher. Überall sonst wird vermutet. */
const AREA_OF: Partial<Record<Extract<Call, { do: "write" }>["room"], Area>> = { arbeit: "work", gaming: "hobby" };

/** Freier Text: in der Küche ein Einkaufszettel, überall sonst eine Aufgabe. */
async function write({ room, text: words, day }: Extract<Call, { do: "write" }>): Promise<Said> {
  const now = nowLocal();
  if (room === "kueche") {
    const outcome = await handeln.addArticles(parseArticles(words));
    // Stand alles schon drauf, gibt es nichts zurückzunehmen und nichts Neues zu melden.
    return say(outcome, outcome.ok && outcome.undo ? "Notiert: " : "");
  }
  if (day && day < now.day) return no("Der Tag ist schon vorbei. Nimm heute oder einen, der noch kommt.");
  const read = understand(words, now, day);
  const found = read.day !== null || read.time !== null;
  const checked = checkTask({ title: found ? read.title : words, day: read.day ?? now.day, time: read.time });
  if (!checked.ok) return no(checked.error);
  const area = AREA_OF[room], outcome = handeln.create({ ...checked.value, ...(area && { area }) });
  if (!outcome.ok) return say(outcome);
  const { title, day: when, time } = checked.value;
  const spoken = relativeDay(when!, now.day).replace(/^(Heute|Morgen)$/, (word) => word.toLowerCase());
  return { ...say(outcome), text: `„${title}“ steht jetzt für ${spoken}${time ? ` um ${time}` : ""} im Plan.` };
}

async function move(source: "damon" | "haushalt", id: string, slip: string, day: string): Promise<Said> {
  const { day: today } = nowLocal();
  const tomorrow = addDays(today, 1);
  if (day < today) return no("Der Tag ist schon vorbei.");
  const said = say(await handeln.move(source, id, day), "Gut, ");
  // Der Haushalt kennt nur morgen. Dann ist genau das die nächste Frage.
  if (said.ok || source !== "haushalt" || day === tomorrow) return said;
  return { ...said, replies: [{ label: "Auf morgen", call: { do: "move", id: slip, day: tomorrow } }, { label: "Lass es hier", close: true }] };
}

/** Alles, was an einem Zettel hängt. */
async function carryOutAt(order: Extract<Order, { id: string }>): Promise<Said> {
  const target = targetOf(order.id);
  if (!target) return no(GONE);
  if (order.do === "remove") return order.sure ? say(await remove(target)) : question(target, order.id);

  if (target.source === "ware") {
    const cart = order.do === "cart" ? order.cart : order.do === "complete" ? true : order.do === "reopen" ? false : null;
    return cart === null ? no(UNKNOWN) : say(await handeln.moveArticles([target.id], cart));
  }

  // Ein Hobby ohne feste Tage: Abhaken heisst heute gemacht, mehr gibt es dort nicht zu tun.
  if (target.source === "hobby") return order.do === "complete" ? say(handeln.didHobby(target.id)) : order.do === "reopen" ? say(handeln.undoHobby(target.id)) : no(UNKNOWN);

  if (order.do === "area") return say(handeln.belong(target.source, target.id, order.area));

  let { source, id } = target;
  if (source === "routine") {
    // Der Zettel im Gaming-Zimmer steht für die Routine; abgehakt wird der Eintrag von heute.
    const entry = aufgaben.routineEntries(nowLocal().day).get(id);
    if (!entry) return no("Die Routine ist heute nicht dran.");
    [source, id] = ["damon", entry.id];
  }
  switch (order.do) {
    case "complete":
      return say(await handeln.complete(source, id));
    case "reopen":
      return say(await handeln.reopen(source, id));
    case "skip":
      return say(await handeln.skip(source, id));
    case "later":
      return say(await handeln.later(source, id, order.minutes), "Gut, ");
    case "schedule":
      return say(await handeln.schedule(source, id, order.time), "Gut, ");
    case "move":
      return move(source, id, order.id, order.day);
    case "cart":
      return no(UNKNOWN);
  }
}

export async function carryOut(value: unknown): Promise<Said> {
  const order = parseCall(value);
  if (!order) return no(UNKNOWN);
  switch (order.do) {
    case "write":
      return write(order);
    case "routine": {
      const checked = checkRoutine(order.fields);
      return checked.ok ? say(handeln.startRoutine({ ...checked.value, ...(order.area && { area: order.area }) })) : no(checked.error);
    }
    case "clearCart":
      return say(await handeln.clearCart());
    case "suggestion":
      return say(order.yes ? await handeln.accept(order.key, order.time) : handeln.decline(order.key));
    case "idea":
      return say(order.yes ? await handeln.acceptIdea(order.id) : handeln.declineIdea(order.id));
    case "closeDay":
      return say(handeln.closeDay(order.closed));
    case "meal":
      return carryOutMeal(order.step);
    case "hobby":
      return carryOutHobby(order.step);
    case "undo":
      return say(await handeln.takeBack(order.undo));
    default:
      return carryOutAt(order);
  }
}
