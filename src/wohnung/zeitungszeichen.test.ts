import { describe, expect, it } from "vitest";

import { ALL_SIGNS, footballSign, kickoffSign, pageSign, roundSign, toolSign, topicSign, type Mark } from "@/wohnung/zeitungszeichen";

const all: [string, Mark][] = [...ALL_SIGNS.page.map((name): [string, Mark] => [`Seite ${name}`, pageSign(name)]), ...ALL_SIGNS.topic.map((name): [string, Mark] => [`Thema ${name}`, topicSign(name)]), ...ALL_SIGNS.football.map((name): [string, Mark] => [`Fussball ${name}`, footballSign(name)]), ...ALL_SIGNS.tool.map((name): [string, Mark] => [`Werkzeug ${name}`, toolSign(name)])];
const numbers = (path: string) => path.match(/-?(?:\d+\.?\d*|\.\d+)/g)!.map(Number);

describe("Die Zeichen der Zeitung", () => {
  it.each(all)("%s ist gezeichnet und bleibt in seinem Feld", (_name, { ink, fill }) => {
    expect(ink).toMatch(/^M/); expect(ink).not.toMatch(/NaN|undefined|Infinity/); expect(fill).not.toMatch(/NaN|undefined|Infinity/);
    const all = numbers(ink); expect(Math.min(...all)).toBeGreaterThan(-13); expect(Math.max(...all)).toBeLessThan(26);
  });
  it("keine zwei Rubriken sehen gleich aus", () => { const inks = ALL_SIGNS.page.map((name) => pageSign(name).ink); expect(new Set(inks).size).toBe(inks.length); });
  it("sieht jedes Mal gleich aus, egal was vorher gezeichnet wurde", () => { const first = pageSign("inland").ink; kickoffSign("18:30"); expect(pageSign("inland").ink).toBe(first); });
  it("die Uhr zeigt den Anpfiff, das Blatt den Spieltag", () => { expect(kickoffSign("15:30").ink).not.toBe(kickoffSign("20:30").ink); expect(roundSign(15).number).toBe("15"); });
  it("Gelb gibt es nur für Lieblinge und für das, was läuft", () => { expect(all.filter(([, { tint }]) => tint === "gelb").map(([name]) => name)).toEqual(["Fussball live", "Werkzeug star"]); });
});
