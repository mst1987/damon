import "server-only";

import type { Headline } from "@/wohnung/vertrag";

/**
 * Was in der Zeitung steht, die Damon auf der Couch liest: die öffentlichen
 * Feeds von Tagesschau (RSS) und WDR (Atom). Gefragt wird nur vom Server aus und
 * ohne jede Angabe zur Person. Die Texte bleiben, wie die Redaktion sie schrieb;
 * weg kommt nur, was kein Text ist. Fällt alles aus, ist die Zeitung leer.
 */

type Feed = { source: string; url: string };
const FEEDS: readonly Feed[] = [
  { source: "Tagesschau", url: "https://www.tagesschau.de/index~rss2.xml" },
  // Köln, Bonn, Leverkusen und Umgebung. Einen eigenen Feed nur für Köln gibt es nicht.
  { source: "WDR", url: "https://www1.wdr.de/nrw/rheinland/uebersicht-rheinland-100.feed" },
];

export const MAX_NEWS = 12;
/** Auf zwei Meldungen aus der Welt kommt eine von nebenan. */
const PER_ROUND = [2, 1];
const MAX_AGE_MS = 48 * 60 * 60_000;
const FRESH_MS = 15 * 60_000;
const RETRY_MS = 60_000;
/** Länger ist eine alte Zeitung nicht besser als keine. */
const STALE_MS = 3 * 60 * 60_000;
const TIMEOUT_MS = 6000;
const MAX_BYTES = 2_000_000;
const MAX_ENTRIES = 120;

// --- Lesen -------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", shy: "", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß",
  ndash: "–", mdash: "—", hellip: "…", bdquo: "„", ldquo: "“", rdquo: "”", sbquo: "‚", lsquo: "‘", rsquo: "’", laquo: "«", raquo: "»", euro: "€",
  eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", deg: "°", middot: "·", acute: "´",
};

function decode(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (whole, decimal, hex, name) => {
    if (name) return Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : whole;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  });
}

/** Text ohne Auszeichnung. Ergebnis ist schlichter Text, nie HTML: Wer ihn zeigt, setzt ihn auch als Text ein. */
export function plainText(raw: string): string {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw);
  return decode(
    (cdata ? cdata[1] : decode(raw))
      .replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
      .replace(/<\/?[a-z!][^>]*>/gi, " ")
  )
    .replace(/[\p{Cc}\p{Zs}\u2028\u2029]+/gu, " ")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .trim();
}

function field(entry: string, ...names: string[]): string {
  for (const name of names) {
    const raw = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}\\s*>`).exec(entry)?.[1];
    const text = raw === undefined ? "" : plainText(raw);
    if (text) return text;
  }
  return "";
}

/** RSS schreibt die Adresse zwischen die Klammern, Atom in ein Attribut. */
function linkOf(entry: string): string | null {
  const tags = entry.match(/<link\b[^>]*>/g) ?? [];
  const alternate = tags.find((tag) => /\bhref=/.test(tag) && !/\brel=["'](?!alternate)/.test(tag));
  const address = field(entry, "link") || decode(/\bhref=["']([^"']+)["']/.exec(alternate ?? "")?.[1] ?? "");
  try {
    const url = new URL(address);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Liest RSS 2.0 und Atom. Was unvollständig ist oder nichts zum Vorlesen hat, fällt weg. */
export function parseFeed(xml: string, source: string): Headline[] {
  const entries = xml.slice(0, MAX_BYTES).match(/<(item|entry)\b[\s\S]*?<\/\1\s*>/g) ?? [];
  return entries.slice(0, MAX_ENTRIES).flatMap((entry): Headline[] => {
    const title = field(entry, "title");
    const text = field(entry, "description", "summary");
    const href = linkOf(entry);
    // `updated` ist beim WDR die Zeit der Meldung, `published` nur die der letzten Auslieferung.
    const at = Date.parse(field(entry, "pubDate", "updated", "published", "dc:date"));
    if (!title || !href || Number.isNaN(at) || title.length > 300 || text.length > 1500) return [];
    // Videos und Sendungen wiederholen als Text nur ihren Titel.
    if (!text || text === title) return [];
    return [{ id: href, title, text, source, href, at: new Date(at).toISOString() }];
  });
}

/** Mischt die Quellen, jede für sich das Neueste zuerst. Was in zweien steht, kommt einmal. */
export function mixNews(feeds: readonly (readonly Headline[])[], now: number): Headline[] {
  const seen = new Set<string>();
  const queues = feeds.map((feed) =>
    feed
      .filter(({ at }) => now - Date.parse(at) < MAX_AGE_MS)
      .sort((a, b) => b.at.localeCompare(a.at))
      .filter(({ href, title }) => {
        const keys = [href, title.toLowerCase()];
        if (keys.some((key) => seen.has(key))) return false;
        keys.forEach((key) => seen.add(key));
        return true;
      })
  );
  const mixed: Headline[] = [];
  while (mixed.length < MAX_NEWS && queues.some((queue) => queue.length > 0)) {
    queues.forEach((queue, index) => mixed.push(...queue.splice(0, PER_ROUND[index] ?? 1)));
  }
  return mixed.slice(0, MAX_NEWS);
}

// --- Holen -------------------------------------------------------------------

async function fetchFeed({ source, url }: Feed): Promise<Headline[]> {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Antwort ${response.status}`);
    return parseFeed(await response.text(), source);
  } catch (error) {
    console.error(`nachrichten (${source}):`, (error as Error).message);
    return [];
  }
}

type Shelf = { news: Headline[]; loaded: number; tried: number; loading: Promise<void> | null };
const shared = globalThis as unknown as { damonNachrichten?: Shelf };

async function restock(shelf: Shelf): Promise<void> {
  const news = mixNews(await Promise.all(FEEDS.map(fetchFeed)), Date.now());
  if (news.length > 0) Object.assign(shelf, { news, loaded: Date.now() });
  shelf.loading = null;
}

/** Höchstens zwölf Meldungen. Geholt wird erst, wenn jemand fragt, und dann für eine Viertelstunde. */
export async function loadNews(): Promise<Headline[]> {
  const shelf = (shared.damonNachrichten ??= { news: [], loaded: 0, tried: 0, loading: null });
  const now = Date.now();
  if (!shelf.loading && now - shelf.loaded > FRESH_MS && now - shelf.tried > RETRY_MS) {
    shelf.tried = now;
    shelf.loading = restock(shelf);
  }
  await shelf.loading;
  return Date.now() - shelf.loaded < STALE_MS ? shelf.news : [];
}
