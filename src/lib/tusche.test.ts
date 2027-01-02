import { describe, expect, it } from "vitest";

import { box, chance, drawThing, drift, INK, outline, shape, stroke, THINGS, type Draw, type ThingName } from "@/lib/tusche";

const NAMES = Object.keys(THINGS) as ThingName[];
const numbers = (d: string) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);

describe("Der Strich", () => {
  it("ist jedes Mal derselbe", () => {
    expect(outline(box(0, 0, 200, 60), 5)).toBe(outline(box(0, 0, 200, 60), 5));
    expect(outline(box(0, 0, 200, 60), 5)).not.toBe(outline(box(0, 0, 200, 60), 6));
  });
  it("bleibt nah an der Form und schliesst sich", () => {
    for (const seed of [1, 7, 40]) for (const wild of [0.5, 0.9, 1.4]) {
      const d = outline(box(0, 0, 300, 80), seed, wild), points = numbers(d);
      expect(d.endsWith("Z")).toBe(true);
      expect(points.length).toBeGreaterThan(20);
      for (const [x, y] of points) { expect(Math.min(Math.abs(x), Math.abs(x - 300), Math.abs(y), Math.abs(y - 80))).toBeLessThanOrEqual(wild * 1.5 + 0.06); expect(x).toBeGreaterThan(-3); expect(x).toBeLessThan(303); }
    }
  });
  it("ist ungleich dick: zwei Umrisse, einer dünner, und sie liegen nicht aufeinander", () => {
    const [a, b] = [...shape(box(0, 0, 120, 40), "#abc", 3).matchAll(/d="([^"]+)"[^>]*stroke-width="([\d.]+)"/g)];
    expect(a[1]).not.toBe(b[1]);
    expect(Number(a[2])).toBe(3);
    expect(Number(b[2])).toBeLessThan(2);
  });
  it("zittert weich, nicht sprunghaft", () => {
    for (let x = 0; x < 20; x += 0.1) { expect(Math.abs(drift(x + 0.1, 3) - drift(x, 3))).toBeLessThan(0.2); expect(chance(x)).toBeGreaterThanOrEqual(0); expect(chance(x)).toBeLessThan(1); }
  });
  it("beginnt und endet, wo er soll", () => {
    const points = numbers(stroke(10, 20, 210, 20, INK));
    expect(Math.abs(points[0][0] - 10)).toBeLessThan(1);
    expect(Math.abs(points.at(-1)![0] - 210)).toBeLessThan(1);
  });
});

describe("Die Dinge", () => {
  it.each(NAMES)("%s: in jeder Grösse gezeichnet, in Tusche, ohne Verlauf", (name) => {
    for (const [w, h] of [[30, 30], [44, 44], [320, 64], [1700, 90]]) for (const on of [false, true]) {
      const svg = drawThing(name, w, h, 5, { on });
      expect(svg).not.toMatch(/NaN|undefined|Infinity|url\(|Gradient|filter/);
      expect(svg).toContain(INK);
      expect(svg.length).toBeLessThan(16000);
    }
  });
  it.each(["einschub", "fach", "loch", "taste"] as const)("%s: gewählt sieht anders aus", (name) => {
    expect(drawThing(name, 200, 60, 5, { on: true })).not.toBe(drawThing(name, 200, 60, 5));
  });
  it("nehmen eine Farbe an", () => {
    for (const name of NAMES.filter((one) => one !== "gestell")) expect(drawThing(name, 200, 60, 5, { tone: "#123456" })).toContain("#123456");
  });
  it("ohne Fläche entsteht nichts", () => {
    expect(drawThing("einschub", 0, 40)).toBe("");
    expect(drawThing("einschub", 40, NaN)).toBe("");
  });
  it("ein Zimmer kann ein eigenes mitbringen", () => {
    const card: Draw = (w, h, seed, { tone = "#fff" }) => shape(box(2, 2, w - 2, h - 2), tone, 3, seed);
    expect(drawThing(card, 80, 40, 2, { tone: "#fe0000" })).toBe(shape(box(2, 2, 78, 38), "#fe0000", 3, 2));
  });
});
