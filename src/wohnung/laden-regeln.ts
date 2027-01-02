import type { Slip } from "@/wohnung/vertrag";
import type { Answer, Talk } from "@/wohnung/worte";

/**
 * Wie man durch den Laden geht: aus der Liste werden Halte, einer nach dem
 * anderen, und an jedem stehen höchstens vier Sachen gross vor uns. Was einmal
 * seinen Platz hat, behält ihn, bis es gekauft ist: Sonst stünde im Regal
 * plötzlich alles woanders. Alles hier ist rein.
 */

/** Mehr Sachen an einem Halt wären am Telefon zu klein zum Antippen. */
export const PER_STOP = 4;
export const NO_SHELF = "Sonstiges";
export type Stop = { /** Bleibt gleich, solange es den Halt gibt. */ key: string; shelf: string; /** Die Plätze im Regal: unten rechts, unten links, oben links, oben rechts. Leer heisst: war da, ist weg. */ places: (string | null)[] };

export const shelfOf = ({ shelf }: Slip) => shelf?.trim() || NO_SHELF;

/** Womit zusammengesetzte Waren oft enden: Davor darf man trennen. */
const TAILS = /(?<=.{3})(tabs|mittel|papier|handschuhe?|so[sß]+en?|sauce|filet|brust|fleisch|milch|käse|wasser|saft|brot|brötchen|pulver|beutel|t[uü]ch(?:er)?|creme|pasta|salat|butter|flocken|nudeln|brühe|rollen?|seife|reiniger|würstchen|wurst|schinken|kuchen|joghurt|kartoffeln?|tomaten?|zwiebeln?|bohnen|erbsen|schokolade|riegel|kaffee|gläser|packung(?:en)?|flaschen?|futter|birnen?|früchte|beeren|gewürz|suppe|chips|kerzen?|batterien?)$/i;
/** Ein langes Wort in zwei Teilen: am Bindestrich, sonst vor einem bekannten Ende. Findet er nichts, bleibt es ganz. */
export function seam(word: string): [first: string, rest: string] {
  const dash = word.indexOf("-", 2); if (dash > 0 && dash < word.length - 2) return [word.slice(0, dash + 1), word.slice(dash + 1)];
  const at = word.search(TAILS); return at > 0 ? [`${word.slice(0, at)}-`, word.slice(at)] : [word, ""];
}

/** Teilt gleichmässig: Aus fünf werden drei und zwei, nicht vier und eins. */
export function split<T>(list: readonly T[], most = PER_STOP): T[][] {
  const parts = Math.ceil(list.length / most), out: T[][] = [];
  for (let n = 0, from = 0; n < parts; n += 1) { const count = Math.ceil((list.length - from) / (parts - n)); out.push(list.slice(from, from + count)); from += count; }
  return out;
}

type Shopping = { open: readonly Slip[]; cart: readonly Slip[]; /** Die Abteilungen in der Reihenfolge, in der man durch den Laden geht. */ shelves?: readonly string[] };
/** Die Halte zur Liste. `old` sind die von eben: Neues kommt dazu, der Rest bleibt stehen. */
export function stopsOf({ open, cart, shelves = [] }: Shopping, old: readonly Stop[] = []): Stop[] {
  const here = new Set([...open, ...cart].map(({ id }) => id)), rank = (shelf: string) => { const n = shelves.indexOf(shelf); return n < 0 ? shelves.length : n; };
  const stops = old.map((stop) => ({ ...stop, places: stop.places.map((id) => (id !== null && here.has(id) ? id : null)) })).filter(({ places }) => places.some((id) => id !== null));
  const placed = new Set(stops.flatMap(({ places }) => places)), fresh = open.filter(({ id }) => !placed.has(id));
  for (const shelf of new Set(fresh.map(shelfOf))) {
    const left = fresh.filter((slip) => shelfOf(slip) === shelf).map(({ id }) => id);
    const last = stops.filter((stop) => stop.shelf === shelf).at(-1);
    if (last) {
      // Erst die Lücken im letzten Regal dieser Abteilung.
      const places = [...last.places];
      for (let n = 0; n < PER_STOP && left.length > 0; n += 1) if ((places[n] ?? null) === null) places[n] = left.shift()!;
      last.places = places;
    }
    if (left.length === 0) continue;
    const used = [...old, ...stops].filter((stop) => stop.shelf === shelf).map(({ key }) => Number(key.slice(key.lastIndexOf("#") + 1))), from = Math.max(0, ...used) + 1;
    const more = split(left).map((places, n): Stop => ({ key: `${shelf}#${from + n}`, shelf, places })), behind = last ? stops.indexOf(last) + 1 : stops.findIndex((stop) => rank(stop.shelf) > rank(shelf));
    stops.splice(behind < 0 ? stops.length : behind, 0, ...more);
  }
  return stops;
}

const isIn = (ids: ReadonlySet<string>) => (id: string | null): id is string => id !== null && ids.has(id);
/** Wie viele Sachen an diesem Halt noch fehlen. */
export const leftAt = (stop: Stop | undefined, open: ReadonlySet<string>): number => stop?.places.filter(isIn(open)).length ?? 0;
/** Der nächste Halt, an dem noch etwas fehlt: erst nach vorn, dann von vorne. `null` heisst: alles im Wagen. */
export function nextStop(stops: readonly Stop[], open: ReadonlySet<string>, from: number): number | null {
  for (let n = 1; n <= stops.length; n += 1) { const at = (from + n) % stops.length; if (leftAt(stops[at], open) > 0) return at; }
  return null;
}
/** Die Abteilungen für „Wohin?“: wie viel dort noch fehlt, und an welchem Halt man landet. */
export function departments(stops: readonly Stop[], open: ReadonlySet<string>): { shelf: string; left: number; key: string }[] {
  const out = new Map<string, { shelf: string; left: number; key: string }>();
  for (const stop of stops) {
    const left = leftAt(stop, open), known = out.get(stop.shelf);
    if (!known) out.set(stop.shelf, { shelf: stop.shelf, left, key: stop.key });
    else { if (known.left === 0 && left > 0) known.key = stop.key; known.left += left; }
  }
  return [...out.values()];
}

// --- Was er dazu sagt -----------------------------------------------------------
const things = (count: number) => (count === 1 ? "Eine Sache fehlt" : `${count} Sachen fehlen`);
const PAY: Answer = { label: "Ja, fertig", then: { act: "pay" } }, ON: Answer = { label: "Nein, weiter", close: true }, HOME: Answer = { label: "Zur Wohnung", then: { act: "back" } };
/** Fertig? Solange etwas fehlt, fragt er nach. */
export function asksDone(open: readonly Slip[], cart: readonly Slip[]): Talk {
  if (cart.length === 0) return { text: open.length === 0 ? "Auf der Liste steht nichts." : "Im Wagen liegt noch nichts. Wieder nach Hause?", answers: [HOME, { label: "Ich schau noch", close: true }] };
  if (open.length === 0) return { text: `Alles drin, ${cart.length === 1 ? "eine Sache" : `${cart.length} Sachen`}. Schon bezahlt?`, answers: [PAY, { label: "Noch nicht", close: true }] };
  const names = open.length <= 2 ? `: ${open.map(({ title }) => title).join(" und ")}` : "";
  return { text: `${things(open.length)} noch${names}. Trotzdem fertig? ${open.length === 1 ? "Sie bleibt" : "Sie bleiben"} auf der Liste.`, answers: [PAY, ON] };
}
/** Wohin als Nächstes? Was fertig ist, steht hinten. */
export function asksWhere(stops: readonly Stop[], open: ReadonlySet<string>): Talk {
  const list = departments(stops, open), sorted = [...list.filter(({ left }) => left > 0), ...list.filter(({ left }) => left === 0)];
  return { text: "Wohin als Nächstes?", answers: [...sorted.slice(0, 8).map(({ shelf, left, key }): Answer => ({ label: left > 0 ? `${shelf} ${left}` : shelf, then: { act: "aisle", to: key } })), { label: "Hier bleiben", close: true }] };
}
/** Was im Wagen liegt, das Letzte zuerst. */
export function asksBack(cart: readonly Slip[], latest: readonly string[]): Talk {
  const rank = (id: string) => { const n = latest.lastIndexOf(id); return n < 0 ? -1 : n; }, list = [...cart].sort((a, b) => rank(b.id) - rank(a.id)).filter(({ can }) => can.length > 0);
  return { text: list.length > 0 ? `${cart.length === 1 ? "Eine Sache" : `${cart.length} Sachen`} im Wagen. Soll etwas wieder raus?` : "Der Wagen ist noch leer.", answers: [...list.slice(0, 6).map(({ id, title }): Answer => ({ label: title, call: { do: "cart", id, cart: false } })), { label: "Passt so", close: true }] };
}
/** Der erste Satz im Laden. */
export function welcome(shopping: { status: "da" | "aus" | "fehler"; reason: string; open: readonly Slip[]; cart: readonly Slip[] }): Talk {
  const { status, reason, open, cart } = shopping;
  if (status !== "da") return { text: reason, answers: [HOME] };
  if (open.length === 0) return cart.length > 0 ? { text: "Es ist alles im Wagen. Fehlt noch was?", answers: [] } : { text: "Auf der Liste steht nichts. Was brauchen wir?", answers: [] };
  return { text: open.length === 1 ? "Nur eine Sache. Das geht schnell." : `${open.length} Sachen. Ich geh vor.`, answers: [] };
}
/** Oben steht gross die Zahl, daneben, was sie sagt. */
export const headline = (open: number, cart: number) => (open > 0 ? { big: String(open), top: open === 1 ? "Sache" : "Sachen", low: open === 1 ? "fehlt noch" : "fehlen noch" } : cart > 0 ? { big: String(cart), top: "Alles drin", low: "ab zur Kasse" } : { big: "0", top: "Nichts auf", low: "der Liste" });
