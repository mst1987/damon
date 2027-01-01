import { describe, expect, it } from "vitest";
import { CANVAS, MOTION, Pace, Repaint, SETTLES } from "@/wohnung/guete";

describe("wann der Raum neu gemalt wird", () => {
  const calm = (one: Repaint, key: string, n: number) => Array.from({ length: n }, () => one.next(key, 0.7)).filter(Boolean);
  it("lässt ihn liegen, solange sich nichts ändert", () => {
    const one = new Repaint(); expect(one.next("a", 0.7)).toEqual({ part: 1, soft: false });
    expect(calm(one, "a", 500)).toEqual([]);
  });
  it("bleibt in einer Bewegung immer gleich fein, auch wenn sie kurz stockt", () => {
    const one = new Repaint(); one.next("a", 0.7); calm(one, "a", 20); one.next("0", 0.7);
    const parts = new Set<number>(); for (let n = 1; n < 200; n += 1) { const paint = one.next(String(n % 5 === 0 ? n - 1 : n), 0.7); if (paint) parts.add(paint.part); }
    expect([...parts]).toEqual([0.7]);
  });
  it("wird danach genau einmal scharf, und zwar weich", () => {
    const one = new Repaint(); one.next("a", 0.7); one.next("b", 0.7); one.next("c", 0.7);
    expect(calm(one, "c", SETTLES * 10)).toEqual([{ part: 1, soft: true }]);
  });
  it("malt eine einzelne Änderung gleich scharf", () => {
    const one = new Repaint(); one.next("a", 0.7); calm(one, "a", 30);
    expect(one.next("b", 0.7)).toEqual({ part: 1, soft: false }); expect(calm(one, "b", 60)).toEqual([]);
  });
});

describe("ob das Gerät mitkommt", () => {
  const run = (pace: Pace, ms: number, moves: boolean, n: number) => Array.from({ length: n }, () => pace.note(ms, moves)).filter(Boolean).length;
  it("geht in Bewegung herunter, wenn es ruckelt, und versucht das Alte nicht noch einmal", () => {
    const pace = new Pace(), start = pace.part; run(pace, 34, true, 90); const lower = pace.part; expect(lower).toBeLessThan(start);
    run(pace, 16.7, true, 2000); expect(pace.part).toBe(lower);
  });
  it("geht hinauf, wenn Luft ist", () => { const pace = new Pace(); run(pace, 16.7, true, 1000); expect(pace.part).toBe(MOTION[0]); });
  it("rührt die Leinwand nur an, wenn es auch im Stand nicht reicht", () => {
    const pace = new Pace(); expect(run(pace, 34, true, 1000)).toBe(0); expect(pace.sharp).toBe(1);
    expect(run(pace, 34, false, 1000)).toBe(CANVAS.length - 1); expect(pace.sharp).toBe(CANVAS.at(-1));
  });
  it("lässt sich von einem einzelnen Hänger nicht stören", () => { const pace = new Pace(); for (let n = 0; n < 900; n += 1) pace.note(n % 10 === 0 ? 50 : 16.7, false); expect(pace.sharp).toBe(1); });
});
