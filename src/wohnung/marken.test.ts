import { describe, expect, it } from "vitest";

import { THINGS } from "@/wohnung/dinge";
import { evade, isDoing, lookOf, markOf, marksIn, pointOn, SHOWN, wordAt, type Box } from "@/wohnung/marken";
import { drawSign } from "@/wohnung/markenzeichen";
import { SCREEN, TV } from "@/wohnung/moebel";
import type { RoomName } from "@/wohnung/vertrag";

const ROOMS = Object.keys(THINGS) as RoomName[], calm = { free: true, pointed: false, doing: false, since: SHOWN + 1, mouse: Infinity };

describe("Zeichen an den Dingen", () => {
  it("gibt jedem Ding ein Zeichen", () => { for (const room of ROOMS) for (const thing of THINGS[room]) expect(markOf(room, thing), `${room}: ${thing.word}`).not.toBeNull(); });
  it("zeigt dieselbe Sache nur einmal im Zimmer, die mit Pfeil zuerst", () => {
    for (const room of ROOMS) { const marks = marksIn(room).map(({ mark }) => mark), opens = marks.map((mark) => mark.opens); expect(new Set(marks.map(({ sign }) => sign)).size, room).toBe(marks.length); expect(opens, room).toEqual([...opens].sort((a, b) => Number(b) - Number(a))); }
  });
  it("trägt einen Pfeil, wenn etwas aufgeht, und keinen am Schalter", () => {
    const of = (room: RoomName, word: string) => markOf(room, THINGS[room].find((thing) => thing.word === word)!)!;
    expect(of("kueche", "Kühlschrank").opens).toBe(true); expect(of("kueche", "Einkaufstasche")).toMatchObject({ sign: "wagen", opens: true }); expect(of("kueche", "Essensplan")).toMatchObject({ sign: "essensplan", word: "Essensplan", opens: true }); expect(of("heute", "Sofa").opens).toBe(true); expect(of("arbeit", "Schreibtisch").opens).toBe(true); expect(of("heute", "Lampe").opens).toBe(false); expect(of("heute", "Pflanze").opens).toBe(false);
  });
  it("sitzt am Ding, auch wenn es woanders steht", () => {
    const [{ thing, mark }] = marksIn("kueche"), moved = { ...thing, l: thing.l + 100, r: thing.r + 100, z: thing.z + 40 }, a = pointOn(thing, mark), b = pointOn(moved, mark);
    expect([b[0] - a[0], b[1] - a[1], b[2] - a[2]].map(Math.round)).toEqual([100, 0, 40]);
  });
  it("steht im Hobbyraum neben dem, was dort zu lesen ist", () => {
    const { thing: serie, mark: flame } = marksIn("gaming").find(({ mark }) => mark.sign === "flamme")!, { thing: telly, mark: pad } = marksIn("gaming").find(({ mark }) => mark.sign === "pad")!;
    expect(pointOn(serie, flame)[1]).toBeLessThan(SCREEN.y - 20); expect(telly.word).toBe("Fernseher"); expect(pointOn(telly, pad)[1]).toBeLessThan(TV.low - 20);
  });
  it("weiss, was Damon gerade tut", () => { const of = (word: string) => THINGS.heute.find((thing) => thing.word === word)!; expect(isDoing(of("Staffelei"), "staffelei")).toBe(true); expect(isDoing(of("Staffelei"), "sessel")).toBe(false); expect(isDoing(of("Lampe"), "sessel")).toBe(false); });
  it("zeichnet jedes Zeichen vollständig", () => { for (const room of ROOMS) for (const { mark } of marksIn(room)) { const svg = drawSign(mark.sign, mark.opens); expect(svg, mark.sign).not.toMatch(/NaN|undefined/); expect(svg.includes("wo-pfeil"), mark.sign).toBe(mark.opens); } });
});

describe("Wann man sie sieht", () => {
  const list = markOf("kueche", THINGS.kueche[0])!, lamp = markOf("heute", THINGS.heute.find(({ word }) => word === "Lampe")!)!;
  it("zeigt beim Eintreten alle und lässt danach nur die mit Pfeil leise stehen", () => { expect(lookOf(list, { ...calm, since: 1 })).toBe("da"); expect(lookOf(lamp, { ...calm, since: 1 })).toBe("da"); expect(lookOf(list, calm)).toBe("leise"); expect(lookOf(lamp, calm)).toBe("weg"); });
  it("holt sie, wenn die Maus näher kommt", () => { expect(lookOf(lamp, { ...calm, mouse: 90 })).toBe("da"); expect(lookOf(lamp, { ...calm, mouse: 400 })).toBe("weg"); });
  it("zeigt nichts an, was er schon tut, ausser man deutet darauf", () => { expect(lookOf(lamp, { ...calm, doing: true, since: 1 })).toBe("weg"); expect(lookOf(lamp, { ...calm, doing: true, pointed: true })).toBe("zeigt"); });
  it("lässt stehen, was für dich aufgeht, auch wenn er schon dabei ist", () => expect(lookOf(list, { ...calm, doing: true })).toBe("leise"));
  it("bleibt weg, wo kein Platz ist", () => expect(lookOf(list, { ...calm, free: false, pointed: true })).toBe("weg"));
});

describe("Ausweichen", () => {
  const frame: Box = { l: 0, r: 400, t: 100, b: 700 }, half = [30, 20] as const, face: Box = { l: 180, r: 240, t: 300, b: 360 };
  const at = (home: readonly [number, number], off: readonly [number, number]): Box => ({ l: home[0] + off[0] - 30, r: home[0] + off[0] + 30, t: home[1] + off[1] - 20, b: home[1] + off[1] + 20 });
  const apart = (a: Box, b: Box) => a.r <= b.l || a.l >= b.r || a.b <= b.t || a.t >= b.b;
  it("bleibt am Ding, wenn nichts im Weg ist", () => expect(evade([80, 500], half, [face], frame)).toEqual([0, 0]));
  it("rückt auf dem kürzesten Weg neben sein Gesicht", () => { const off = evade([235, 330], half, [face], frame)!; expect(off[0]).toBeGreaterThan(0); expect(off[1]).toBe(0); expect(apart(at([235, 330], off), face)).toBe(true); });
  it("verdeckt auch den Zettel daneben nicht", () => { const slip: Box = { l: 240, r: 400, t: 250, b: 420 }, off = evade([220, 330], half, [face, slip], frame)!; expect(apart(at([220, 330], off), face)).toBe(true); expect(apart(at([220, 330], off), slip)).toBe(true); });
  it("bleibt im Bild und verschwindet, wenn sein Ding draussen ist", () => { expect(evade([390, 500], half, [], frame)).toEqual([-20, 0]); expect(evade([700, 500], half, [], frame)).toBeNull(); });
  it("geht ganz weg, wenn ringsum alles voll ist", () => expect(evade([200, 400], half, [{ l: 0, r: 400, t: 100, b: 700 }], frame)).toBeNull());
  it("weicht der Blase nicht aus, sondern ist so lange weg", () => { expect(evade([210, 330], half, [{ ...face, brief: true }], frame)).toBeNull(); expect(evade([80, 500], half, [{ ...face, brief: true }], frame)).toEqual([0, 0]); });
  it("zittert nicht, wenn er nur ein wenig schwankt", () => {
    let kept: readonly [number, number] | null = null; const home = [235, 330] as const, seen = new Set<string>();
    for (const sway of [0, 2, -2, 1, 3, -1, 2]) { kept = evade(home, half, [{ ...face, l: face.l + sway, r: face.r + sway }], frame, kept); seen.add(kept![1] === 0 && kept![0] > 0 ? "rechts" : "woanders"); }
    expect([...seen]).toEqual(["rechts"]);
  });
  it("geht zurück an seinen Platz, wenn er weg ist", () => expect(evade([235, 330], half, [], frame, [41, 0])).toEqual([0, 0]));
  it("stellt das Wort unter das Zeichen, daneben oder darüber, nie vor das Gesicht", () => {
    expect(wordAt([80, 500], half, [50, 30], [face], frame)).toEqual({ shift: 0, above: false });
    const beside = wordAt([150, 300], half, [50, 30], [face], frame)!; expect(beside.above).toBe(false); expect(150 + beside.shift + 50).toBeLessThan(face.l);
    expect(wordAt([210, 275], half, [50, 30], [{ ...face, l: 60, r: 380 }], frame)).toEqual({ shift: 0, above: true });
  });
});
