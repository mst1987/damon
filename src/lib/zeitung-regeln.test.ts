import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadNews, loadPaper, parseFeed } from "@/lib/nachrichten";
import { aboutClub, FIRST_CHOICE, frontPage, MAX_STORIES, orderSections, parseChoice, SECTION_KEYS, SECTIONS, sectionStories, toggleSection, type Paper } from "@/lib/zeitung-regeln";
import type { Headline } from "@/wohnung/vertrag";

/** Gebaut wie die echten Feeds vom 1. Januar 2027, die Texte sind erfunden. */
const file = (name: string) => readFileSync(new URL(`../test/zeitung/${name}.xml`, import.meta.url));
const feed = (name: string, source: string) => parseFeed(file(name).toString("utf8"), source);
const NOW = Date.parse("2027-01-01T18:00:00Z");
const story = (id: string, hours = 1, more: Partial<Headline> = {}): Headline => ({ id, title: id, text: "Text", source: "X", href: `https://example.org/${id}`, at: new Date(NOW - hours * 3_600_000).toISOString(), ...more });

describe("die Wahl", () => {
  it("stellt Lieblinge nach vorn und verliert keine Rubrik", () => {
    expect(orderSections({ sections: ["spiele", "fussball"] }).slice(0, 3)).toEqual(["spiele", "fussball", "inland"]);
    expect(orderSections({ sections: ["spiele"] })).toHaveLength(SECTION_KEYS.length);
    expect(toggleSection(FIRST_CHOICE, "technik").sections).toEqual(["fussball", "technik"]);
    expect(toggleSection(FIRST_CHOICE, "fussball").sections).toEqual([]);
  });

  it("liest Gespeichertes und lässt Unfug weg", () => {
    expect(parseChoice('{"sections":["technik","quatsch","technik"],"club":65,"goals":true}')).toEqual({ sections: ["technik"], club: 65, goals: true });
    for (const raw of [null, "", "{", 7, []]) expect(parseChoice(raw)).toMatchObject({ club: null, goals: false });
    expect(parseChoice({ sections: [], club: "65", goals: "ja" })).toEqual({ sections: [], club: null, goals: false });
  });
});

describe("sectionStories", () => {
  it("nimmt das Neueste zuerst, nichts doppelt, nichts Altes und nicht zu viel", () => {
    expect(sectionStories("inland", [[story("a", 5), story("b", 1)], [story("a", 5), story("c", 73)]], NOW).map(({ id }) => id)).toEqual(["b", "a"]);
    expect(sectionStories("wissen", [[story("c", 73)]], NOW)).toHaveLength(1);
    expect(sectionStories("inland", [Array.from({ length: 40 }, (_, n) => story(`m${n}`, n))], NOW)).toHaveLength(MAX_STORIES);
  });

  it("lässt Werbung und einzelne Videos weg und beim Sport den Fussball", () => {
    const filler = ["heise-Angebot: iX-Workshop: Wireshark", "Tor 2 - Rocco Reitz", "Skispringen in Garmisch - 1. Durchgang im Re-Live"].map((title, n) => story(`f${n}`, 1, { title }));
    expect(sectionStories("technik", [[...filler, story("b"), story("c", 1, { title: "Tor in letzter Minute" })]], NOW).map(({ id }) => id)).toEqual(["b", "c"]);
    const sport = sectionStories("sport", [feed("sportschau", "Sportschau")], NOW);
    expect(sport.length).toBeGreaterThan(0);
    expect(sport.every(({ href }) => !href.includes("/fussball/"))).toBe(true);
  });

  it("liest Feeds, wie Sportschau und heise sie bauen", () => {
    expect(feed("sportschau-bundesliga", "Sportschau")[0]).toMatchObject({ title: "Probe: Wintertransfers - wer noch sucht", text: "Ein erfundener Text über Wechsel im Januar.", source: "Sportschau" });
    expect(sectionStories("fussball", [feed("sportschau-bundesliga", "Sportschau")], NOW)).toHaveLength(2);
    expect(sectionStories("technik", [feed("heise", "heise online")], NOW).map(({ title }) => title)).toEqual(["Probe: Neue Sprachversion erschienen"]);
  });
});

it("zeigt auf der Titelseite jede Meldung nur einmal", () => {
  const paper: Paper = { choice: FIRST_CHOICE, lead: [story("a"), story("b"), story("c")], sections: [
    { key: "inland", label: "Inland", stories: [story("a"), story("c"), story("d"), story("e")] }, { key: "ausland", label: "Ausland", stories: [story("d"), story("f")] }, { key: "wissen", label: "Wissen", stories: [story("a")] },
  ] };
  const front = frontPage(paper, 2, 2);
  expect(front.lead.map(({ id }) => id)).toEqual(["a", "b"]);
  expect(front.sections.map(({ key, stories }) => [key, stories.map(({ id }) => id)])).toEqual([["inland", ["c", "d"]], ["ausland", ["f"]]]);
});

it("findet Meldungen zum Verein als ganzes Wort", () => {
  const all = [story("a", 1, { title: "1. FC Köln: Neuer Trainer" }), story("b", 1, { text: "In Kölnisch Wasser" }), story("c", 1, { title: "BVB: Pause" })];
  expect(aboutClub(all, ["Köln", "1. FC Köln"]).map(({ id }) => id)).toEqual(["a"]);
  expect(aboutClub(all, ["Dortmund", "BVB"]).map(({ id }) => id)).toEqual(["c"]);
  expect(aboutClub(all, [])).toEqual([]);
});

describe("loadPaper", () => {
  const net = vi.fn<(url: string) => Promise<Response>>();
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", net);
    net.mockReset().mockImplementation(async (url) => url.includes("golem") ? new Response(new Uint8Array(file("golem-spiele")), { headers: { "Content-Type": "application/rss+xml; charset=ISO-8859-1" } })
      : url.includes("heise") ? new Response(new Uint8Array(file("heise"))) : url.includes("sportschau") ? new Response(new Uint8Array(file(url.includes("bundesliga") ? "sportschau-bundesliga" : "sportschau"))) : new Response("", { status: 503 }));
    delete (globalThis as { damonFeeds?: unknown }).damonFeeds;
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("bringt die Rubriken, die etwas haben, die Lieblinge vorn", async () => {
    const paper = await loadPaper({ sections: ["spiele", "fussball"], club: null, goals: false });
    expect(paper.sections.map(({ key }) => key)).toEqual(["spiele", "fussball", "technik", "sport"]);
    expect(paper.lead).toEqual([]);
  });

  it("liest Golem mit Umlauten und ohne die Schlagworte am Ende", async () => {
    const [{ stories }] = (await loadPaper({ sections: ["spiele"], club: null, goals: false })).sections;
    expect(stories[0].text).toBe("Eine Bastlerin bringt ein großes Spiel auf ein kleines Gerät.");
    expect(stories.map(({ title, text }) => title + text).join(" ")).toMatch(/[äöü]/);
    expect(stories.every(({ text }) => !/�|\(|cpx/.test(text))).toBe(true);
  });

  it("holt einen Feed nur einmal, auch wenn Couch und Zeitung ihn brauchen", async () => {
    await loadPaper(FIRST_CHOICE);
    const before = net.mock.calls.length, urls = new Set(net.mock.calls.map(([url]) => url));
    expect(before).toBe(urls.size);
    expect(before).toBe(1 + SECTION_KEYS.reduce((sum, key) => sum + SECTIONS[key].feeds.length, 0));
    await loadNews();
    expect(net).toHaveBeenCalledTimes(before);
  });
});
