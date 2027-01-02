import type { Headline } from "@/wohnung/vertrag";

/**
 * Die Rubriken der Zeitung und wie sie geordnet wird. Rein und ohne Netz:
 * Geholt wird in `nachrichten.ts`, gemerkt wird die Wahl in `zeitung-wahl.ts`.
 */

export const SECTION_KEYS = ["fussball", "inland", "ausland", "rheinland", "wirtschaft", "wissen", "technik", "sport", "spiele"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export type Feed = { source: string; url: string };
type Section = { label: string; feeds: readonly Feed[]; /** So alt darf eine Meldung hier werden. Aus der Wissenschaft kommt seltener etwas als aus der Politik. */ days: number };

const tagesschau = (path: string): Feed => ({ source: "Tagesschau", url: `https://www.tagesschau.de/${path}index~rss2.xml` });
const sportschau = (path: string): Feed => ({ source: "Sportschau", url: `https://www.sportschau.de/${path}index~rss2.xml` });

/** Was auf Seite eins oben steht: so gereiht, wie es die Redaktion gereiht hat. */
export const LEAD: Feed = tagesschau("");
/** Köln, Bonn, Leverkusen und Umgebung. Einen eigenen Feed nur für Köln gibt es nicht. */
export const NEARBY: Feed = { source: "WDR", url: "https://www1.wdr.de/nrw/rheinland/uebersicht-rheinland-100.feed" };

export const SECTIONS: Record<SectionKey, Section> = {
  fussball: { label: "Fußball", feeds: [sportschau("fussball/bundesliga/"), sportschau("fussball/")], days: 7 },
  inland: { label: "Inland", feeds: [tagesschau("inland/")], days: 3 },
  ausland: { label: "Ausland", feeds: [tagesschau("ausland/")], days: 3 },
  rheinland: { label: "Rheinland", feeds: [NEARBY], days: 3 },
  wirtschaft: { label: "Wirtschaft", feeds: [tagesschau("wirtschaft/")], days: 3 },
  wissen: { label: "Wissen", feeds: [tagesschau("wissen/")], days: 14 },
  technik: { label: "Technik", feeds: [{ source: "heise online", url: "https://www.heise.de/rss/heise-top-atom.xml" }], days: 7 },
  sport: { label: "Sport", feeds: [sportschau("")], days: 3 },
  spiele: { label: "Spiele", feeds: [{ source: "Golem", url: "https://rss.golem.de/rss.php?ms=games&feed=RSS2.0" }], days: 7 },
};

/** Was der Leser eingestellt hat. */
export type Choice = {
  /** Lieblingsrubriken, die wichtigste zuerst. Sie stehen vorn. */
  sections: readonly SectionKey[];
  /** Nummer des Lieblingsvereins bei OpenLigaDB. Ohne Wahl `null`, geraten wird nicht. */
  club: number | null;
  /** Darf Damon von selbst etwas sagen, wenn der Verein ein Tor schiesst? */
  goals: boolean;
};
export const FIRST_CHOICE: Choice = { sections: ["fussball"], club: null, goals: false };

const isSection = (value: unknown): value is SectionKey => (SECTION_KEYS as readonly unknown[]).includes(value);

/** Liest die gespeicherte oder geschickte Wahl. Was nicht passt, fällt weg, der Rest gilt. */
export function parseChoice(raw: unknown): Choice {
  let value = raw;
  if (typeof raw === "string") {
    try { value = JSON.parse(raw); } catch { return FIRST_CHOICE; }
  }
  if (typeof value !== "object" || value === null) return FIRST_CHOICE;
  const { sections, club, goals } = value as Record<string, unknown>;
  return {
    sections: Array.isArray(sections) ? [...new Set(sections.filter(isSection))] : FIRST_CHOICE.sections,
    club: typeof club === "number" && Number.isSafeInteger(club) && club > 0 ? club : null,
    goals: goals === true,
  };
}

/** Lieblinge vorn, dahinter die übrigen in der gewohnten Reihenfolge. */
export const orderSections = ({ sections }: Pick<Choice, "sections">): SectionKey[] => [...sections, ...SECTION_KEYS.filter((key) => !sections.includes(key))];

/** Ein Stern an oder aus. Ein neuer Liebling kommt hinter die, die es schon sind. */
export const toggleSection = (choice: Choice, key: SectionKey): Choice => ({
  ...choice,
  sections: choice.sections.includes(key) ? choice.sections.filter((one) => one !== key) : [...choice.sections, key],
});

const keysOf = ({ href, title }: Headline) => [href, title.toLowerCase()];
/** Lässt weg, was schon da war, und merkt sich den Rest. */
function unseen(stories: readonly Headline[], seen: Set<string>): Headline[] {
  return stories.filter((story) => {
    const keys = keysOf(story);
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

const DAY_MS = 24 * 60 * 60_000;
export const MAX_STORIES = 14;
/** Was im selben Feed steht und keine Meldung ist: Eigenwerbung, Aufzeichnungen und die einzelnen Videos zur Wahl „Tor des Monats“. */
const isFiller = ({ title }: Headline) => /^(?:heise-angebot|anzeige|verlagsangebot)\b|^Tor \d+ - |\bre-live\b/i.test(title);

/** Macht aus den Feeds einer Rubrik ihre Seite: das Neueste zuerst, nichts doppelt, nichts Altes. */
export function sectionStories(key: SectionKey, feeds: readonly (readonly Headline[])[], now: number): Headline[] {
  const fresh = feeds.flat().filter((story) => {
    const age = now - Date.parse(story.at);
    // Beim Sport bleibt der Fussball draussen: Er hat seine eigene Seite.
    return age < SECTIONS[key].days * DAY_MS && !isFiller(story) && !(key === "sport" && new URL(story.href).pathname.startsWith("/fussball/"));
  });
  return unseen(fresh.sort((a, b) => b.at.localeCompare(a.at)), new Set()).slice(0, MAX_STORIES);
}

export type PaperSection = { key: SectionKey; label: string; stories: readonly Headline[] };
export type Paper = { /** Seite eins, in der Reihenfolge der Redaktion. */ lead: readonly Headline[]; sections: readonly PaperSection[]; choice: Choice };

/**
 * Was auf die Titelseite kommt: je Rubrik die ersten Meldungen. Dieselbe Meldung
 * steht oft in zwei Rubriken; auf der Titelseite kommt sie nur einmal.
 */
export function frontPage({ lead, sections }: Paper, leads: number, each: number): { lead: Headline[]; sections: PaperSection[] } {
  const seen = new Set<string>(), top = unseen(lead, seen).slice(0, leads);
  // Nur was wirklich oben steht, gilt als gezeigt.
  seen.clear();
  top.flatMap(keysOf).forEach((key) => seen.add(key));
  return {
    lead: top,
    sections: sections.flatMap((section) => {
      const stories: Headline[] = [];
      for (const story of section.stories) {
        if (stories.length === each) break;
        stories.push(...unseen([story], seen));
      }
      return stories.length > 0 ? [{ ...section, stories }] : [];
    }),
  };
}

/** Meldungen, in denen der Verein vorkommt. Gesucht wird der Name, unter dem ihn alle kennen, als ganzes Wort. */
export function aboutClub(stories: readonly Headline[], names: readonly string[]): Headline[] {
  const words = names.filter(Boolean).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return [];
  const found = new RegExp(`(?<![\\p{L}\\d])(?:${words.join("|")})(?![\\p{L}\\d])`, "iu");
  return stories.filter(({ title, text }) => found.test(title) || found.test(text));
}
