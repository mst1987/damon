import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { footballAt, parseMatches, type Fixture } from "@/lib/fussball-regeln";
import { broadcastLine, broadcastOf, coloursOf, isOnAir } from "@/lib/spieltag";

const A = { id: 1, name: "Verein Eins", short: "Eins" }, B = { id: 2, name: "Verein Zwei", short: "Zwei" }, C = { id: 3, name: "Verein Drei", short: "Drei" }, D = { id: 4, name: "Verein Vier", short: "Vier" };
/** Samstag, der 9. Januar 2027, in Ortszeit. */
const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute).getTime();
const match = (id: number, kickoff: number, more: Partial<Fixture> = {}): Fixture => ({ id, round: 1, kickoff, home: A, away: B, finished: false, score: null, half: null, goals: [], ...more });
const first = match(1, at(9, 15, 30)), other = match(2, at(9, 18, 30), { home: C, away: D }), second = match(3, at(16, 20, 30), { round: 2, home: C, away: A });
const show = (now: number, matches: Fixture[] = [first, other, second], club: number | null = A.id) => broadcastOf(footballAt(matches, 2026, now, now), club, `2027-01-${String(new Date(now).getDate()).padStart(2, "0")}`);

describe("Auf dem Fernseher", () => {
  it("steht das nächste Spiel, mit dem Tag und nur am selben Tag ohne", () => {
    expect(show(at(6, 12))).toMatchObject({ state: "next", head: "Nächstes Spiel", when: "Sa 15:30", score: null }); expect(isOnAir(show(at(6, 12)))).toBe(false);
    expect(show(at(9, 10))).toMatchObject({ when: "15:30" }); expect(show(at(1, 12))).toMatchObject({ when: "9.1. 15:30" });
    expect(broadcastLine(show(at(6, 12))!)).toBe("Als Nächstes Eins gegen Zwei, Sa 15:30.");
  });
  it("läuft das Spiel mit Stand und Uhrzeit, aber ohne erfundene Minute", () => {
    expect(show(at(9, 15, 10))).toMatchObject({ state: "soon", when: "15:30" }); expect(isOnAir(show(at(9, 15, 10)))).toBe(true);
    const live = show(at(9, 15, 52), [{ ...first, score: { home: 1, away: 0 } }, other, second])!;
    expect(live).toMatchObject({ state: "live", head: "läuft, Stand 15:52", score: { home: 1, away: 0 } }); expect(isOnAir(live)).toBe(true);
    expect(broadcastLine(live)).toBe("Eins gegen Zwei läuft, 1:0. Stand 15:52."); expect(JSON.stringify(live)).not.toMatch(/minute/i);
  });
  it("bleibt nach dem Abpfiff das Ergebnis, am nächsten Tag noch, dann kommt das nächste Spiel", () => {
    const over = { ...first, finished: true, score: { home: 2, away: 1 } }, all = [over, { ...other, finished: true, score: { home: 0, away: 0 } }, second];
    expect(show(at(9, 18), all)).toMatchObject({ state: "over", head: "Abpfiff", score: { home: 2, away: 1 } }); expect(show(at(10, 10), all)).toMatchObject({ head: "Gestern" });
    expect(show(at(12, 10), all)).toMatchObject({ state: "next", home: C, when: "Sa 20:30" }); expect(isOnAir(show(at(9, 18), all))).toBe(false);
  });
  it("sagt ehrlich, wenn niemand ein Ergebnis einträgt", () => {
    expect(show(at(9, 18))).toMatchObject({ state: "over", head: "Noch kein Ergebnis", score: null }); expect(broadcastLine(show(at(9, 18))!)).toBe("Eins gegen Zwei ist vorbei. Das Ergebnis fehlt noch.");
  });
  it("bleibt ohne Verein, ohne Daten und ohne Spiel aus", () => {
    expect(show(at(9, 16), undefined, null)).toBeNull(); expect(broadcastOf(null, 1, "2027-01-09")).toBeNull(); expect(show(at(9, 16), undefined, 99)).toBeNull();
  });
});

describe("Die Farben", () => {
  it("gibt es für jeden Verein der Liga, zwei oder drei", () => {
    const clubs = new Map(parseMatches(JSON.parse(readFileSync("src/test/fussball/saison-2026.json", "utf8"))).flatMap(({ home, away }) => [[home.id, home.name], [away.id, away.name]] as const));
    expect(clubs.size).toBe(18);
    for (const [id, name] of clubs) { const dyes = coloursOf(id); expect(dyes?.length, name).toBeGreaterThanOrEqual(2); expect(new Set(dyes).size, name).toBe(dyes!.length); }
    expect(coloursOf(999999)).toBeNull(); expect(coloursOf(null)).toBeNull();
  });
});
