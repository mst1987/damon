import { describe, expect, it } from "vitest";
import { Motion } from "@/figur3d/bewegung";
import { shoulderOf, SIDES, type Look } from "@/figur3d/haltung";
import { HOLD } from "@/figur3d/hand";
import { length, point, sub, type V3 } from "@/figur3d/mathe";
import { handsOf, spineOf } from "@/figur3d/rumpf";
import { CALM, follow, mousing, padding, type Aside, type Play, type PlayPlace } from "@/figur3d/zocken";

const DESK: PlayPlace = { screen: [6, 105, 154], keys: [30, 30, 42], mouse: [-29, 25, 42] }, TV: PlayPlace = { screen: [0, 30, 128] };
const MOMENT = { mood: "bereit" as const, trick: null, since: 5, lasts: 1, facing: -1 as const, gaze: { x: 0, y: 0 } };
/** Spielt so lange, gerade nach vorn gewandt, und gibt jede Haltung heraus. */
function plays(play: (time: number) => Partial<Play>, { seconds = 3, pad = false, away }: { seconds?: number; pad?: boolean; away?: Aside } = {}, each: (look: Look, mouse: V3 | null, time: number) => void = () => {}) {
  const motion = new Motion(); let now = CALM, mouse: V3 | null = null, look!: Look; const shape = (own: Look, time: number) => { if (pad) padding(own, time, now, TV, away); else mouse = mousing(own, time, now, DESK, away); };
  for (let n = 0; n < seconds * 60; n += 1) { const time = n / 60; now = follow(now, { ...CALM, busy: 1, ...play(time) }, 1 / 60); look = motion.update({ ...MOMENT, time }, 1 / 60, 0, { heading: 0, rest: 0, what: "spielt", shape: (own) => shape(own, time) }); if (time > 1) each(look, mouse, time); } return look;
}
const handOf = (look: Look, side: 0 | 1): V3 => point(handsOf(look, spineOf(look.pose))[side], HOLD);

describe("Spielen mit Maus und Tastatur", () => {
  it("hat die rechte Hand an der Maus und nimmt sie mit", () => {
    const seen: number[] = []; plays((time) => ({ mouse: { x: Math.sin(time * 2), y: Math.cos(time * 3) }, click: time % 0.5 < 0.1 ? 1 : 0 }), {}, (look, mouse) => { const [x, , z] = handOf(look, 0); expect(Math.hypot(x - mouse![0], z - mouse![2])).toBeLessThan(9); seen.push(mouse![0]); });
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(8);
  });

  it("lässt die linke auf den Tasten, auch wenn er in die Kurve geht", () => { plays((time) => ({ lane: Math.sin(time * 2), tight: 0.5 + 0.5 * Math.sin(time), keys: time % 1 < 0.5 ? [1, 1, 0, 0] : [0, 0, 1, 1] }), {}, (look) => { const [x, y, z] = handOf(look, 1); expect(Math.hypot(x - DESK.keys![0], z - DESK.keys![2])).toBeLessThan(13); expect(y).toBeGreaterThan(DESK.keys![1] - 1); }); });
});

describe.each([["am Rechner", false], ["am Fernseher", true]] as const)("Spielen %s", (_, pad) => {
  it("beugt sich vor, wenn es knapp wird, und geht in Kurven mit", () => {
    const calm = plays(() => ({}), { pad }).pose, tight = plays(() => ({ tight: 1 }), { pad }).pose, right = plays(() => ({ lane: 1 }), { pad }).pose, left = plays(() => ({ lane: -1 }), { pad }).pose;
    expect(tight.lean).toBeGreaterThan(calm.lean + 0.1); expect(right.sway).toBeGreaterThan(left.sway + 0.08);
  });

  it("reisst beim Jubeln die Arme hoch, neben dem Kopf und nie davor", () => {
    let top = 0; plays((time) => ({ cheer: time > 1.2 ? 1 : 0 }), { pad, seconds: 3.5 }, (look) => { for (const side of [0, 1] as const) { const hand = handOf(look, side); top = Math.max(top, hand[1]); if (hand[1] > 72) expect(Math.abs(hand[0])).toBeGreaterThan(40); } }); expect(top).toBeGreaterThan(95);
  });

  it("sackt nach einer Niederlage zusammen", () => { const calm = plays(() => ({}), { pad }).pose, sunk = plays(() => ({ slump: 1 }), { pad }).pose; expect(sunk.nod).toBeGreaterThan(calm.nod + 0.2); expect(sunk.hip).toBeLessThan(calm.hip); });

  it("dreht den Kopf zu uns, wenn man ihn anspricht, über die Schulter, die näher liegt", () => { for (const side of [-1, 1] as const) { const { turn, twist } = plays(() => ({}), { pad, away: { share: 1, side } }).pose; expect(side * (turn + twist)).toBeGreaterThan(1); } });

  it("macht den Schirm frei, wenn man ihn sich ansieht", () => {
    const at = (look: Look) => spineOf(look.pose).at([0, 110, 0]), calm = at(plays(() => ({}), { pad, seconds: 2 })), gone = plays(() => ({}), { pad, seconds: 3, away: { share: 0, side: 1, duck: { x: -27, z: -21 } } }), there = at(gone);
    expect(there[0]).toBeLessThan(calm[0] - 20); expect(there[2]).toBeLessThan(calm[2] - 10); for (const side of SIDES) { const { pose } = gone, hand: V3 = side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz]; expect(length(sub(hand, shoulderOf(side)))).toBeLessThan(62); }
  });

  it("überstreckt keinen Arm", () => { plays((time) => ({ lane: Math.sin(time * 3), tight: 1, mouse: { x: Math.sin(time * 5), y: Math.sin(time * 4) } }), { pad }, (look) => { for (const side of SIDES) { const { pose } = look, hand: V3 = side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz]; expect(length(sub(hand, shoulderOf(side)))).toBeLessThan(62); } }); });
});
