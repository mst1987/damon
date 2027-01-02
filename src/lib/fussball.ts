import "server-only";

import { footballAt, freshFor, mergeMatches, parseMatches, retryAfter, roundAt, seasonOf, stateOf, type Fixture, type Football } from "@/lib/fussball-regeln";
import { nowLocal } from "@/lib/zeit";

/**
 * Die Bundesliga von OpenLigaDB (frei, ohne Schlüssel, Daten unter der ODbL).
 * Gefragt wird nur vom Server aus, nur wenn jemand hinsieht, und ohne jede
 * Angabe zur Person. Die ganze Saison kommt höchstens zweimal am Tag. Während
 * gespielt wird, fragen wir einmal je Minute, ob sich am Spieltag etwas geändert
 * hat, und holen ihn nur dann. Bleibt die Antwort aus, gilt der letzte Stand.
 */

const ADDRESS = "https://api.openligadb.de";
const TIMEOUT_MS = 8000;
const PATIENCE_MS = 2500;
const MAX_BYTES = 3_000_000;
/** Spätestens dann kommt wieder die ganze Saison: Spiele werden verlegt. */
const SEASON_MS = 12 * 60 * 60_000;
/** Ein Stand von vorgestern ist noch eine Tabelle, einer von letzter Woche nicht mehr. */
const STALE_MS = 3 * 24 * 60 * 60_000;
/** Nicht immer genau zur vollen Minute, darum bittet OpenLigaDB. */
const SPREAD_MS = 8000;

type Shelf = {
  season: number; matches: Fixture[];
  /** Wann die ganze Saison kam, und wann zuletzt überhaupt etwas. */
  whole: number; loaded: number;
  /** Die Marken, an denen OpenLigaDB Änderungen festmacht, je Spieltag. */
  marks: Map<number, string>;
  fails: number; due: number; loading: Promise<void> | null;
};
const shared = globalThis as unknown as { damonFussball?: Shelf };

async function ask(path: string): Promise<unknown> {
  const response = await fetch(`${ADDRESS}/${path}`, { cache: "no-store", headers: { Accept: "application/json", "User-Agent": "news-reader" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Antwort ${response.status}`);
  const text = await response.text();
  if (text.length > MAX_BYTES) throw new Error("Antwort zu gross");
  return JSON.parse(text) as unknown;
}

async function wholeSeason(shelf: Shelf, now: number): Promise<void> {
  const season = seasonOf(nowLocal(new Date(now)).day);
  let found = parseMatches(await ask(`getmatchdata/bl1/${season}`)), year = season;
  // Im Juli steht die neue Saison manchmal noch nicht fest. Dann gilt die alte.
  if (found.length === 0) { year = season - 1; found = parseMatches(await ask(`getmatchdata/bl1/${year}`)); }
  if (found.length === 0) throw new Error("keine Spiele");
  Object.assign(shelf, { season: year, matches: found, whole: now, marks: new Map() });
}

/** Nur die Spieltage, an denen gerade etwas geschieht, und nur, wenn sich dort etwas geändert hat. */
async function currentRounds(shelf: Shelf, now: number): Promise<void> {
  const busy = new Set(shelf.matches.filter((match) => ["soon", "live"].includes(stateOf(match, now))).map(({ round }) => round)), round = roundAt(shelf.matches, now);
  if (busy.size === 0 && round !== null) busy.add(round);
  for (const one of busy) {
    const mark = String(await ask(`getlastchangedate/bl1/${shelf.season}/${one}`));
    if (shelf.marks.get(one) === mark) continue;
    shelf.matches = mergeMatches(shelf.matches, parseMatches(await ask(`getmatchdata/bl1/${shelf.season}/${one}`)));
    shelf.marks.set(one, mark);
  }
}

async function restock(shelf: Shelf, now: number): Promise<void> {
  try {
    await (now - shelf.whole > SEASON_MS ? wholeSeason(shelf, now) : currentRounds(shelf, now));
    Object.assign(shelf, { loaded: now, fails: 0, due: now + freshFor(shelf.matches, now) + Math.random() * SPREAD_MS });
  } catch (error) {
    shelf.fails += 1;
    shelf.due = now + retryAfter(shelf.fails);
    console.error("fussball:", (error as Error).message);
  } finally {
    shelf.loading = null;
  }
}

/** Spieltag und Tabelle, oder `null`, wenn es nichts zu zeigen gibt. */
export async function loadFootball(): Promise<Football | null> {
  const shelf = (shared.damonFussball ??= { season: 0, matches: [], whole: 0, loaded: 0, marks: new Map(), fails: 0, due: 0, loading: null });
  const now = Date.now();
  if (!shelf.loading && now >= shelf.due) shelf.loading = restock(shelf, now);
  if (shelf.loading) await (shelf.matches.length > 0 ? Promise.race([shelf.loading, new Promise<void>((resolve) => setTimeout(resolve, PATIENCE_MS))]) : shelf.loading);
  return Date.now() - shelf.loaded < STALE_MS ? footballAt(shelf.matches, shelf.season, shelf.loaded, Date.now()) : null;
}
