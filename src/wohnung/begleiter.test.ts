import { describe, expect, it } from "vitest";

import { point, type V3 } from "@/figur3d/mathe";
import { handsOf, spineOf } from "@/figur3d/rumpf";
import { Companion, PACE } from "@/wohnung/begleiter";

const DT = 1 / 60;
/** Lässt ihn so lange gehen, bis er steht, und sagt, was unterwegs war. */
function walked(him: Companion, seconds = 12) {
  let fastest = 0, last: V3 = him.at, time = 0, beamed = false;
  while (time < seconds && (him.moves || time < 0.1)) {
    him.step(DT); time += DT; const far = Math.hypot(him.at[0] - last[0], him.at[2] - last[2]), { beam } = him.show();
    if (beam) beamed = true; else fastest = Math.max(fastest, far / DT); last = him.at;
  }
  return { fastest, time, beamed };
}
const placed = (at: V3) => { const him = new Companion(); him.put(at); return him; };
const yaw = (him: Companion) => him.show().scene.pose.yaw;

describe("Damon im Laden", () => {
  it("steht von Anfang an ruhig und schaut zu uns", () => {
    const him = placed([0, 0, -1.7]), { pose } = him.show().scene;
    expect(Object.values(pose).every(Number.isFinite)).toBe(true); expect(Math.abs(pose.yaw)).toBeLessThan(0.5); expect(him.moves).toBe(false);
  });
  it("geht gemütlich zum nächsten Halt und dreht sich dort wieder um", () => {
    const him = placed([0, 0, -1.7]); him.go([0.03, 0, -6.1], false); const { fastest, time, beamed } = walked(him);
    expect(him.at).toEqual([0.03, 0, -6.1]); expect(fastest).toBeLessThanOrEqual(PACE.walk * 1.02); expect(time).toBeLessThan(5); expect(beamed).toBe(false);
    for (let n = 0; n < 90; n += 1) him.step(DT); expect(Math.abs(yaw(him))).toBeLessThan(0.5);
  });
  it("zeigt uns unterwegs den Rücken: Er geht voraus und nicht rückwärts", () => {
    const him = placed([0, 0, -1.7]); him.go([0, 0, -6.1], false); for (let n = 0; n < 120; n += 1) him.step(DT);
    expect(Math.cos(yaw(him))).toBeLessThan(-0.8);
  });
  it("kehrt um, wenn man es sich anders überlegt", () => {
    const him = placed([0, 0, -1.7]); him.go([0, 0, -6.1], true); for (let n = 0; n < 75; n += 1) him.step(DT); him.go([0, 0, -1.7], true); walked(him); expect(him.at).toEqual([0, 0, -1.7]);
  });
  it("beamt, wenn es weit ist, auch wenn sich das Ziel dabei noch ändert", () => {
    const him = placed([0, 0, -1.7]); him.go([0, 0, -20], true); for (let n = 0; n < 4; n += 1) him.step(DT); him.go([0, 0, -24], true); const { beamed, fastest } = walked(him);
    expect(beamed).toBe(true); expect(fastest).toBe(0); expect(him.at).toEqual([0, 0, -24]);
  });
  it("zeigt zur richtigen Seite und lässt die Hand beim Gehen am Körper", () => {
    const him = placed([0, 0, 0]), out = () => { const look = him.show().scene, [l, r] = handsOf(look, spineOf(look.pose)).map((hand) => point(hand, [0, 0, 0])[0]); return { l, r }; };
    him.points = 1; for (let n = 0; n < 100; n += 1) him.step(DT); const right = out(); expect(right.r).toBeGreaterThan(60); expect(right.l).toBeGreaterThan(-50);
    him.points = -1; for (let n = 0; n < 140; n += 1) him.step(DT); expect(out().l).toBeLessThan(-60);
    him.points = 0; him.go([0, 0, -4], false); let widest = 0; for (let n = 0; n < 150; n += 1) { him.step(DT); if (n > 60) { const { l, r } = out(); widest = Math.max(widest, Math.abs(l), Math.abs(r)); } } expect(widest).toBeLessThan(56);
  });
});
