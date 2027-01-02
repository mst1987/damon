import type { Football, Match, Row, Zone } from "@/lib/fussball-regeln";
import { addDays, formatDay, nowLocal } from "@/lib/zeit";
import { orderSections, SECTION_KEYS, SECTIONS, type Choice, type Paper, type SectionKey } from "@/lib/zeitung-regeln";
import type { RoomName } from "@/wohnung/vertrag";

/**
 * Was auf welcher Seite der grossen Zeitung steht, und wie sich ein Blatt beim
 * Umblättern biegt. Alles hier ist rein; gebaut und bewegt wird in `grosse-zeitung.ts`.
 */
export type PageName = "titel" | SectionKey;
/** So heisst eine Seite oben drüber, und so kurz auf dem schmalen Register. */
export const pageLabel = (page: PageName): string => (page === "titel" ? "Titelseite" : SECTIONS[page].label);
/** Zwei Wörter sind für das schmale Register zu lang. Vorgelesen wird immer der ganze Name. */
const SHORT: Partial<Record<SectionKey, string>> = { rheinland: "Rhein", wirtschaft: "Geld" };
export const tabLabel = (page: PageName): string => (page === "titel" ? "Titel" : (SHORT[page] ?? SECTIONS[page].label));
/** Die Reihenfolge der Seiten: vorn die Titelseite, dann die Lieblinge. */
export const pageOrder = (choice: Pick<Choice, "sections">): PageName[] => ["titel", ...orderSections(choice)];

/** „18:45 Uhr“, „gestern, 20:10“ oder „30. Dezember“. */
export function clockLabel(at: string, today: string): string {
  if (Number.isNaN(Date.parse(at))) return "";
  const { day, time } = nowLocal(new Date(at));
  return day === today ? `${time} Uhr` : day === addDays(today, -1) ? `gestern, ${time}` : formatDay(day).replace(/^\p{L}+, /u, "");
}

/**
 * Will er die Zeitung sehen, wenn er das ins Feld schreibt? Nur eindeutige
 * Wörter: „Sport“ oder „Zeitung kaufen“ kann auch eine Aufgabe sein. In der Küche
 * ist selbst „Zeitung“ etwas für die Einkaufsliste und im Gaming-Zimmer „Zeitung
 * lesen“ eine Routine, dort braucht es ein „Zeig“.
 */
export function paperWish(text: string, room: RoomName = "heute"): PageName | null {
  const plain = text.toLowerCase().replace(/[.!?„“"]/g, "").replace(/\s+/g, " ").trim();
  if (/^(?:was gibt(?:'s| es) neues|was ist (?:heute )?los in der welt)$/.test(plain)) return "titel";
  const verb = /^(?:zeig|zeige|öffne|mach|schlag|ich will|ich möchte)\s+/, asked = verb.test(plain);
  const word = plain.replace(verb, "").replace(/^(?:(?:mir|uns|mal|bitte|doch|noch|die|den|das|alle|große|ganze)\s+)*/, "").replace(/\s+(?:auf|sehen|an|lesen|bitte)$/, "");
  if (/^(?:bundesliga|tabelle|spieltag|bundesliga ?tabelle|bundesliga ?spieltag|fußball ?ergebnisse|fußball ?news)$/.test(word)) return "fussball";
  if (/^(?:zeitung|nachrichten|news|schlagzeilen|titelseite)$/.test(word)) return asked || room === "heute" || room === "arbeit" ? "titel" : null;
  // „Zeig mir Technik“ ist klar, „Technik“ allein nicht.
  return asked ? (SECTION_KEYS.find((key) => SECTIONS[key].label.toLowerCase() === word.replace(/ news$/, "")) ?? null) : null;
}

// --- Fussball ------------------------------------------------------------------

export const isOwn = ({ home, away }: Pick<Match, "home" | "away">, club: number | null) => club !== null && (home.id === club || away.id === club);
/** Was gerade läuft, steht oben; der Rest nach Tagen. */
export function matchDays({ matches }: Pick<Football, "matches">, club: number | null): { live: Match[]; days: { day: string; matches: Match[] }[] } {
  const live = matches.filter(({ state }) => state === "live").sort((a, b) => Number(isOwn(b, club)) - Number(isOwn(a, club))), days: { day: string; matches: Match[] }[] = [];
  for (const match of matches) {
    if (match.state === "live") continue;
    const last = days[days.length - 1];
    if (last?.day === match.day) last.matches.push(match); else days.push({ day: match.day, matches: [match] });
  }
  return { live, days };
}
/** Das Spiel, das man vom eigenen Verein zuerst sehen will: das laufende, sonst das nächste, sonst das letzte. */
export function clubMatch({ matches, next }: Pick<Football, "matches" | "next">, club: number): { match: Match; what: "live" | "next" | "last" } | null {
  const own = matches.find((match) => isOwn(match, club));
  if (own?.state === "live") return { match: own, what: "live" };
  if (next[club]) return { match: next[club], what: "next" };
  return own ? { match: own, what: "last" } : null;
}
export const ZONES: Record<Exclude<Zone, null>, string> = { champions: "Champions League", europe: "Europapokal", playoff: "Relegation", down: "Abstieg" };
/** Die Tabelle in ihren Abschnitten; die Mitte hat keinen Namen. */
export function zonesOf(table: readonly Row[]): { zone: Zone; rows: Row[] }[] {
  const out: { zone: Zone; rows: Row[] }[] = [];
  for (const row of table) { const last = out[out.length - 1]; if (last && last.zone === row.zone) last.rows.push(row); else out.push({ zone: row.zone, rows: [row] }); }
  return out;
}

// --- Die kleine Zeitung auf dem Bild -----------------------------------------------

type Spot = { x: number; y: number };
/** Hat man sie getroffen? Liegt sie flach da, ist sie auf dem Bild nur ein Strich: Dann zählt auch ein Stück darum herum. */
export function hitsPaper(corners: readonly Spot[], { x, y }: Spot, reach = 22): boolean {
  const near = (axis: "x" | "y", at: number) => { const all = corners.map((one) => one[axis]), low = Math.min(...all), high = Math.max(...all), more = Math.max(4, reach - (high - low) / 2); return at > low - more && at < high + more; };
  return corners.length > 0 && near("x", x) && near("y", y);
}

// --- Was liegen bleibt -----------------------------------------------------------

/** Die letzte Ausgabe auf diesem Gerät: Ohne Netz steht sie noch da, mit ihrer Uhrzeit. */
export type Edition = { paper: Paper | null; /** Wann die Meldungen geholt wurden. */ at: string | null; football: Football | null; footballAt: string | null };
export const NO_EDITION: Edition = { paper: null, at: null, football: null, footballAt: null };
export function readEdition(raw: string | null): Edition {
  try {
    const one = JSON.parse(raw ?? "null") as Edition | null;
    if (!one || typeof one !== "object") return NO_EDITION;
    const paper = one.paper && Array.isArray(one.paper.lead) && Array.isArray(one.paper.sections) && one.paper.choice ? one.paper : null, football = one.football && Array.isArray(one.football.matches) && Array.isArray(one.football.table) && one.football.next ? one.football : null;
    return { paper, at: paper && typeof one.at === "string" ? one.at : null, football, footballAt: football && typeof one.footballAt === "string" ? one.footballAt : null };
  } catch { return NO_EDITION; }
}

// --- Auf und zu ------------------------------------------------------------------

const clamp01 = (n: number) => Math.min(1, Math.max(0, n)), soft = (t: number) => t * t * (3 - 2 * t);
/** Wie weit die untere Hälfte schon heruntergeklappt ist. */
export const opensBy = (t: number) => soft(clamp01((t - 0.16) / 0.84));
/** So klein ist sie, wenn sie losfliegt. */
const FAR = 0.36;
/**
 * Wie sie beim Aufklappen dasteht: Sie kommt gerade auf uns zu und wird grösser.
 * Zusammengelegt ist nur die obere Hälfte zu sehen, deshalb sitzt sie so lange
 * tiefer: Die Mitte bleibt, wo sie ist. Zur Seite geht es nie.
 */
export function standsAt(t: number, height: number): { transform: string; opacity: string } {
  const scale = FAR + (1 - FAR) * soft(clamp01(t / 0.78)), down = (1 - opensBy(t)) * 0.25 * height * scale;
  return { transform: `translateY(${down.toFixed(1)}px) scale(${scale.toFixed(4)})`, opacity: clamp01(t / 0.14).toFixed(3) };
}

// --- Ein Blatt biegt sich ----------------------------------------------------------

/** So weit eilt die Kante, an der die Hand zieht, dem Falz voraus. */
const LEAD = 0.42;
/**
 * Wie steil jeder Streifen eines Blatts gerade steht, in Grad gegen die Seite, auf
 * der es lag: 0 liegt noch, 180 liegt drüben. Der erste Streifen sitzt am Falz.
 * Die Hand führt die Kante, der Bauch kommt nach; so bleibt es Papier und wird kein Brett.
 */
export function bendOf(t: number, count: number): number[] {
  return Array.from({ length: count }, (_, n) => { const far = count > 1 ? n / (count - 1) : 1; return 180 * soft(clamp01(t * (1 + LEAD) - LEAD * (1 - far))); });
}
/** Wie dunkel ein Streifen dabei wird: am dunkelsten, wenn er hochkant steht. */
export const shadeOf = (angle: number) => 0.3 * Math.sin((clamp01(angle / 180)) * Math.PI) ** 1.5;
/** Ob ein losgelassenes Blatt hinüberfällt oder zurück. `speed` in Blattbreiten je Sekunde. */
export const fallsOver = (t: number, speed: number) => (Math.abs(speed) > 0.9 ? speed > 0 : t > 0.32);
