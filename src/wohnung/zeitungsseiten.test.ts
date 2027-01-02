import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import type { Football, Match, Row } from "@/lib/fussball-regeln";
import { bendOf, clockLabel, clubMatch, fallsOver, hitsPaper, matchDays, opensBy, pageLabel, pageOrder, paperWish, readEdition, NO_EDITION, shadeOf, standsAt, tabLabel, zonesOf } from "@/wohnung/zeitungsseiten";

const club = (id: number) => ({ id, name: `Verein ${id}`, short: `V${id}` });
const match = (id: number, home: number, away: number, more: Partial<Match> = {}): Match => ({ id, round: 3, home: club(home), away: club(away), score: null, half: null, goals: [], day: "2027-01-09", time: "15:30", open: false, state: "planned", ...more });

describe("Die Seiten", () => {
  it("beginnen mit der Titelseite, dann kommen die Lieblinge", () => {
    expect(pageOrder({ sections: ["technik", "fussball"] }).slice(0, 4)).toEqual(["titel", "technik", "fussball", "inland"]);
    expect(new Set(pageOrder({ sections: ["technik"] })).size).toBe(10);
  });
  it("tragen auf dem schmalen Register ein kurzes Wort, sonst ihren ganzen Namen", () => {
    expect([tabLabel("titel"), tabLabel("rheinland"), tabLabel("wirtschaft"), tabLabel("sport")]).toEqual(["Titel", "Rhein", "Geld", "Sport"]);
    expect([pageLabel("titel"), pageLabel("wirtschaft")]).toEqual(["Titelseite", "Wirtschaft"]);
    for (const page of pageOrder({ sections: [] })) expect(tabLabel(page).length).toBeLessThan(9);
  });
  it("sagen, von wann eine Meldung ist, in Ortszeit", () => {
    expect(clockLabel("2027-01-01T17:45:00Z", "2027-01-01")).toBe("18:45 Uhr");
    expect(clockLabel("2026-12-31T23:10:00Z", "2027-01-01")).toBe("00:10 Uhr");
    expect(clockLabel("2026-12-31T19:10:00Z", "2027-01-01")).toBe("gestern, 20:10");
    expect(clockLabel("2026-12-29T19:10:00Z", "2027-01-01")).toBe("29. Dezember");
    expect(clockLabel("Quatsch", "2027-01-01")).toBe("");
  });
});

describe("Was man ins Feld schreibt", () => {
  it.each([["Zeitung", "titel"], ["Nachrichten!", "titel"], ["zeig mir die Zeitung", "titel"], ["Was gibt's Neues?", "titel"], ["Bundesliga", "fussball"], ["Zeig mal die Bundesliga Tabelle", "fussball"], ["Zeig mir Technik", "technik"], ["Öffne Wirtschaft", "wirtschaft"]] as const)("%s öffnet sie", (text, page) => expect(paperWish(text)).toBe(page));
  it.each(["Zeitung kaufen", "Sport", "Fußball", "Technik", "Zeitung abbestellen", "Fußball 19 Uhr", "Zeig mir den Dienstag", "Müll raus", ""])("%s bleibt, was es ist", (text) => expect(paperWish(text)).toBeNull());
  it("in der Küche kommt „Zeitung“ auf die Einkaufsliste, im Gaming-Zimmer wird „Zeitung lesen“ eine Routine", () => {
    expect(paperWish("Zeitung", "kueche")).toBeNull(); expect(paperWish("Zeitung lesen", "gaming")).toBeNull();
    expect(paperWish("Zeig mir die Zeitung", "kueche")).toBe("titel"); expect(paperWish("Bundesliga", "kueche")).toBe("fussball"); expect(paperWish("Bundesliga", "gaming")).toBe("fussball");
  });
});

describe("Fußball", () => {
  const live = match(1, 1, 2, { state: "live", score: { home: 1, away: 0 } }), own = match(2, 7, 3, { state: "live", score: { home: 0, away: 0 } }), later = match(3, 4, 5), sunday = match(4, 6, 8, { day: "2027-01-10" });
  it("was läuft, steht oben, das eigene Spiel zuerst; der Rest nach Tagen", () => {
    const { live: now, days } = matchDays({ matches: [live, own, later, sunday] }, 7);
    expect(now.map(({ id }) => id)).toEqual([2, 1]);
    expect(days.map(({ day, matches }) => [day, matches.length])).toEqual([["2027-01-09", 1], ["2027-01-10", 1]]);
  });
  it("zeigt vom eigenen Verein das laufende Spiel, sonst das nächste, sonst das letzte", () => {
    const over = match(5, 7, 1, { state: "over", score: { home: 2, away: 2 } }), coming = match(6, 2, 7, { round: 4 });
    expect(clubMatch({ matches: [own], next: { 7: coming } }, 7)).toEqual({ match: own, what: "live" });
    expect(clubMatch({ matches: [over], next: { 7: coming } }, 7)).toEqual({ match: coming, what: "next" });
    expect(clubMatch({ matches: [over], next: {} }, 7)).toEqual({ match: over, what: "last" });
    expect(clubMatch({ matches: [over], next: {} }, 99)).toBeNull();
  });
  it("teilt die Tabelle in ihre Abschnitte", () => {
    const row = (rank: number, zone: Row["zone"]) => ({ rank, zone }) as Row;
    expect(zonesOf([row(1, "champions"), row(4, "champions"), row(5, "europe"), row(7, null), row(15, null), row(16, "playoff"), row(17, "down")]).map(({ zone, rows }) => [zone, rows.length])).toEqual([["champions", 2], ["europe", 1], [null, 2], ["playoff", 1], ["down", 1]]);
  });
});

describe("Die kleine Zeitung auf dem Bild", () => {
  it("lässt sich auch flach auf dem Polster noch mit dem Finger treffen", () => {
    const flat = [{ x: 100, y: 200 }, { x: 130, y: 200 }, { x: 102, y: 206 }, { x: 134, y: 206 }];
    expect(hitsPaper(flat, { x: 117, y: 220 })).toBe(true); expect(hitsPaper(flat, { x: 117, y: 240 })).toBe(false); expect(hitsPaper(flat, { x: 150, y: 203 })).toBe(false);
    expect(hitsPaper([], { x: 0, y: 0 })).toBe(false);
  });
});

describe("Sie steht fest", () => {
  const steps = Array.from({ length: 101 }, (_, n) => n / 100), read = (t: number) => /^translateY\((-?[\d.]+)px\) scale\(([\d.]+)\)$/.exec(standsAt(t, 800).transform)!.slice(1).map(Number);
  it("kommt gerade auf uns zu: grösser und nach vorn, nie zur Seite und nie schief", () => {
    let before = 0;
    for (const t of steps) { const [, scale] = read(t); expect(scale).toBeGreaterThanOrEqual(before); before = scale; }
  });
  it("behält dabei ihre Mitte, auch solange nur die obere Hälfte da ist", () => {
    for (const t of steps) { const [down, scale] = read(t), shown = 1 - opensBy(t); expect(Math.abs(down - (shown * 800 * scale) / 4)).toBeLessThan(0.2); }
  });
  it("steht offen genau auf ihrem Platz", () => { expect(standsAt(1, 800)).toEqual({ transform: "translateY(0.0px) scale(1.0000)", opacity: "1.000" }); });
  it("wird von nichts anderem bewegt: Beim Blättern und beim Wechsel der Rubrik dreht sich nur das Blatt", () => {
    const code = readFileSync(fileURLToPath(new URL("./grosse-zeitung.ts", import.meta.url)), "utf8"), css = readFileSync(fileURLToPath(new URL("../app/stil/zeitung.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    // Verschoben wird das Buch nur beim Auf- und Zuklappen, und das rechnet `standsAt`; danach ist alles wieder leer.
    expect([...code.matchAll(/(?:book|left|right)\.style\.(?:transform|translate|left|right|margin\w*) = ([^;]+);/g)].map(([, to]) => to)).toEqual(["transform", 'book.style.transformOrigin = book.style.perspectiveOrigin = book.style.opacity = ""']);
    for (const [, where, what] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const pages = /\.gz-(?:buch|seite|links|rechts|innen)(?![\w-])[^ >+~]*$|\.(?:faltet|blaettert)(?![\w-])/; if (!where.split(",").some((one) => pages.test(one.trim()))) continue;
      expect(what, where.trim()).not.toMatch(/(?:^|[;\s])(?:transform|translate|transition|animation(?!: none))\s*:/);
      if (/faltet|blaettert|data-seite/.test(where)) expect(what, where.trim()).not.toMatch(/(?:^|[;\s])(?:left|right|inset|margin[\w-]*|width)\s*:/);
    }
  });
});

describe("Die letzte Ausgabe", () => {
  it("liest, was sie geschrieben hat", () => {
    const edition = { paper: { lead: [], sections: [], choice: { sections: [], club: 7, goals: false } }, at: "2027-01-01T17:45:00Z", football: { matches: [], table: [], next: {} } as unknown as Football, footballAt: "2027-01-01T17:46:00Z" };
    expect(readEdition(JSON.stringify(edition))).toEqual(edition);
  });
  it("fängt bei Unsinn von vorn an", () => {
    for (const raw of [null, "", "{", "7", "null", "[]", '{"paper":{"lead":1}}', '{"football":{"matches":[]}}']) expect(readEdition(raw)).toEqual(NO_EDITION);
  });
});

describe("Ein Blatt", () => {
  it("liegt am Anfang flach und am Ende flach drüben", () => {
    expect(bendOf(0, 7)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(bendOf(1, 7).map(Math.round)).toEqual([180, 180, 180, 180, 180, 180, 180]);
  });
  it("wird an der Aussenkante geführt, der Falz kommt nach", () => {
    for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) { const angles = bendOf(t, 7); for (let n = 1; n < 7; n += 1) expect(angles[n]).toBeGreaterThanOrEqual(angles[n - 1]); expect(angles[6]).toBeGreaterThan(angles[0]); }
  });
  it("biegt sich weich: kein Knick zwischen zwei Streifen, und jeder geht nur vorwärts", () => {
    let before = bendOf(0, 7);
    for (let t = 0.02; t <= 1; t += 0.02) { const now = bendOf(t, 7); now.forEach((angle, n) => { expect(angle).toBeGreaterThanOrEqual(before[n]); if (n) expect(angle - now[n - 1]).toBeLessThan(24); }); before = now; }
  });
  it("ist hochkant am dunkelsten", () => { expect(shadeOf(0)).toBe(0); expect(shadeOf(180)).toBeCloseTo(0); expect(shadeOf(90)).toBeGreaterThan(shadeOf(40)); });
  it("fällt mit Schwung hinüber, sonst ab einem Drittel", () => { expect(fallsOver(0.1, 2)).toBe(true); expect(fallsOver(0.8, -2)).toBe(false); expect(fallsOver(0.2, 0)).toBe(false); expect(fallsOver(0.4, 0)).toBe(true); });
});
