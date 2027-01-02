import { describe, expect, it } from "vitest";

import { armTo, skullFrame, type Look } from "@/figur3d/haltung";
import { HOLD } from "@/figur3d/hand";
import { JOINTS, SCREEN } from "@/figur3d/koerper";
import { direction, dot, ease, length, multiply, point, sub, turn, undo, type M4, type V3 } from "@/figur3d/mathe";
import { handsOf, spineOf } from "@/figur3d/rumpf";
import { beat, holds, ROUND, sorting, sortingProps } from "@/figur3d/sortieren";
import { CALM, jolts, standing, wish } from "@/test/figur";

/** So liegt das Fach vor ihm, wenn er auf dem Tritt steht (`SLOT` und `platz` in `moebel-post.ts`), und so ist er gedreht. */
const SLOT: V3 = [70.7, 98.8, 18], FRONT: V3 = [59.8, 98.8, 26.7], YAW = 0.9;
/** Er sortiert, und man sieht ihm Bild für Bild zu. */
function sorts(seconds: number, see: (look: Look, time: number, feet: number) => void, rests: (time: number) => number = () => 0) {
  const body = standing(); let steps = 0, clock = 0; const was = [false, false];
  for (let frame = 1; frame <= seconds * 60; frame += 1) {
    const time = frame / 60, still = rests(time); clock += (1 - still) / 60;
    const look = body.update(wish({ time, since: time }), 1 / 60, 0, { heading: 0, rest: YAW, what: "sortiert", shape: (now) => sorting(now, clock, { slot: SLOT, front: FRONT, rests: still, on: ease(time, 0, 0.6), breath: time }) });
    for (const [one, { swing }] of body.feet.entries()) { const up = Boolean(swing && swing.t > 0); if (up && !was[one]) steps += 1; was[one] = up; }
    see(look, clock, steps);
  }
}

describe("Briefe sortieren", { timeout: 60_000 }, () => {
  it("braucht für jeden Brief anders lange und fängt danach von vorn an", () => {
    const starts: number[] = []; let last = -1;
    for (let n = 0; n < 6500; n += 1) { const time = n / 100, { letter, t } = beat(time); expect(t).toBeGreaterThanOrEqual(0); expect(t).toBeLessThanOrEqual(ROUND); if (letter !== last) { expect(letter).toBe(last + 1); starts.push(time); last = letter; } }
    const lasts = starts.slice(1).map((time, n) => time - starts[n]); expect(Math.min(...lasts)).toBeGreaterThan(ROUND - 0.03); expect(Math.max(...lasts)).toBeGreaterThan(ROUND + 2); expect(new Set(lasts.map((one) => one.toFixed(1))).size).toBeGreaterThan(4);
    // Die Zeit springt nie, auch nicht, wenn er überlegt.
    for (let n = 0; n < 6500; n += 1) { const a = beat(n / 100), b = beat((n + 1) / 100); if (a.letter === b.letter) expect(b.t - a.t).toBeLessThan(0.011); }
  });

  it("bewegt sich ohne Ruck, auch wenn man ihn dabei anspricht", () => {
    const { wrong, see } = jolts("sortieren", CALM); sorts(32, (look) => see(look), (time) => ease(time, 9, 9.6) - ease(time, 13, 13.6) + ease(time, 18.2, 18.8) - ease(time, 20, 20.6)); expect(wrong).toEqual([]);
  });

  it("lässt die Füsse stehen", () => { let settled = 0, all = 0; sorts(40, (_, time, steps) => { if (time < 3) settled = steps; all = steps; }); expect(all).toBe(settled); });

  it("schiebt den Brief wirklich ins Fach und lässt ihn dort", () => {
    let near = Infinity, gone = false;
    sorts(20, (look, time) => {
      const { t } = beat(time); if (time < 4.5) return; const slot = direction(turn(0, look.pose.yaw, 0), SLOT), hand = point(handsOf(look, spineOf(look.pose))[1], HOLD), off = length(sub(hand, slot));
      if (t > 2.5 && t < 2.62) near = Math.min(near, off); if (t > 2.7 && t < 3.4) { gone = true; expect(holds(time)).toBe(false); }
    });
    expect(near).toBeLessThan(4); expect(gone).toBe(true);
  });

  it("hat nie etwas vor dem Gesicht, auch nicht beim Lesen und Zuhören", () => {
    const wrong = new Set<string>();
    sorts(34, (look, time) => {
      const spine = spineOf(look.pose), skull = multiply(spine.chest, skullFrame(look.pose)), hands = handsOf(look, spine) as readonly [M4, M4];
      const spots: [string, V3][] = [...hands.map((hand, n): [string, V3] => [n ? "rechte Hand" : "linke Hand", point(hand, HOLD)]), ...sortingProps(time, hands).flatMap(({ name, model }) => { const [w, h] = name === "brief" ? [15.5, 10.3] : [13, 8.5]; return ([[-w, -h], [w, -h], [w, h], [-w, h], [0, 0]] as const).map(([x, y]): [string, V3] => [name, point(model, [x, y, 0])]); })];
      for (const [name, from] of spots) {
        // Von uns aus geradeaus nach hinten: Trifft man dort seinen Schirm, war etwas davor.
        const a = undo(skull, from), b = undo(skull, [from[0], from[1], from[2] - 1]), way = sub(b, a), far = (SCREEN.z - a[2]) / way[2], x = a[0] + way[0] * far, y = a[1] + way[1] * far;
        if (far > 0 && Math.abs(x) < SCREEN.half[0] && Math.abs(y - SCREEN.y) < SCREEN.half[1]) wrong.add(`${name} bei ${beat(time).t.toFixed(1)}`);
      }
    }, (time) => ease(time, 20, 20.6) - ease(time, 26, 26.6));
    expect([...wrong]).toEqual([]);
  });

  it("hält den Stoss dicht am Körper und streckt den Arm zum Fach nicht durch", () => {
    let wide = 0, straight = 0;
    sorts(20, ({ pose, elbows }, time) => {
      if (time < 1) return;
      wide = Math.max(wide, Math.hypot(pose.lx, pose.lz));
      const shoulder = JOINTS.shoulder as V3, arm = armTo([shoulder[0], shoulder[1], shoulder[2]], [pose.rx, pose.ry, pose.rz], 1, elbows![1]), upper = sub(shoulder, arm.joint), lower = sub(arm.end, arm.joint); straight = Math.max(straight, (Math.acos(Math.max(-1, dot(upper, lower) / length(upper) / length(lower))) * 180) / Math.PI);
    });
    expect(wide).toBeLessThan(44); expect(straight).toBeLessThan(140);
  });

  it("wendet sich uns zu, solange er zuhört, und behält den Brief in der Hand", () => {
    let busy = 0, heard = 0, held = false; sorts(8, (look, time) => { const faces = Math.abs(look.pose.yaw + look.pose.twist + look.pose.turn); if (time > 1.3 && time < 1.4) busy = faces; heard = faces; held = holds(time); }, (time) => ease(time, 1.5, 2.1));
    expect(heard).toBeLessThan(busy); expect(heard).toBeLessThan(0.6); expect(held).toBe(true);
  });
});
