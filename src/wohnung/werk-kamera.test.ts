import { describe, expect, it } from "vitest";

import type { V3 } from "@/figur3d/mathe";
import { TALL } from "@/wohnung/bewohner";
import { PROJEKTE, SCREEN_BIG, SCREENS_SIDE, type Panel } from "@/wohnung/moebel-projekte";
import { seenAt, workRoom, workScreen, workSeat } from "@/wohnung/werk-kamera";

const PHONES = [[390, 844], [360, 667], [412, 915]], DESKS = [[1920, 1000], [1440, 900], [1366, 680], [1280, 720]], ALL = [...PHONES, ...DESKS];
const frame = ([wide, high]: number[]) => ({ wide: wide > high, aspect: wide / high });
/** Ein Punkt auf einem Schirm: 0 bis 1 von links und von oben. Der grosse ist gewölbt, seine Enden kommen nach vorn. */
const on = ({ at: [x, y, z], yaw, wide, high, bend = 0 }: Panel, u: number, v: number): V3 => { const a = (u - 0.5) * wide, d = -bend * (2 * u - 1) ** 2, [s, c] = [Math.sin(yaw), Math.cos(yaw)]; return [x + a * c + d * s, y + (1 - v) * high, z - a * s + d * c]; };
const CORNERS = [[0, 0], [1, 0], [0, 1], [1, 1]];
/** Das Papier auf dem grossen Schirm, wie `projekt-schirme.ts` es malt (2224 mal 800). */
const PAPER = { l: 440 / 2224, r: 1140 / 2224, t: 136 / 800, b: 760 / 800 };
/** Um seinen Platz herum, in Metern. Sein Kopf ist im Sitzen knapp einen halben zu jeder Seite breit. */
const [x, y, z] = PROJEKTE.spots.platz!.at, him = (aside: number, up: number): V3 => [(x + aside) * 100, (y + up) * 100, z * 100];

describe("der Blick ins Projektzimmer", () => {
  it("zeigt alle drei Schirme ganz", () => {
    for (const size of ALL) for (const panel of [SCREEN_BIG, ...SCREENS_SIDE]) for (const [u, v] of CORNERS) {
      const { x: across, y: down, far } = seenAt(frame(size), 0, on(panel, u, v)), why = `${size.join()} ${u} ${v}`;
      expect(far, why).toBeGreaterThan(0); for (const value of [across, down]) { expect(value, why).toBeGreaterThan(0.05); expect(value, why).toBeLessThan(0.95); }
    }
  });
  it("lässt das Papier mit dem Ticket neben seinem Kopf frei", () => {
    for (const size of ALL) for (const v of [PAPER.t, PAPER.b]) expect(seenAt(frame(size), 0, on(SCREEN_BIG, PAPER.r, v)).x, size.join()).toBeLessThan(seenAt(frame(size), 0, him(-0.5, 1.1)).x - 0.03);
  });
  it("zeigt ihn ganz, rechts vom Papier und unter den schmalen Schirmen", () => {
    for (const size of ALL) {
      const horns = seenAt(frame(size), 0, him(0, TALL.sits)), low = Math.max(...SCREENS_SIDE.map((panel) => seenAt(frame(size), 0, on(panel, 1, 1)).y));
      expect(seenAt(frame(size), 0, him(0.5, 1.1)).x, size.join()).toBeLessThan(0.95); expect(horns.y, size.join()).toBeGreaterThan(low - 0.01);
    }
  });
});

describe("die Fahrt vor den Schirm", () => {
  it("füllt am Ende das ganze Bild, am Telefon wenigstens in der Breite", () => {
    for (const size of ALL) {
      const flat = { ...SCREEN_BIG, bend: 0 }, [tl, tr, bl] = CORNERS.map(([u, v]) => seenAt(frame(size), 1, on(flat, u, v))), wide = size[0] > size[1];
      expect(tl.x, size.join()).toBeLessThan(0); expect(tr.x, size.join()).toBeGreaterThan(1);
      // Näher heran ginge es am Telefon nur durch Damon hindurch: Dort bleibt oben und unten ein schmaler Rand, den der aufgehende Schirm zudeckt.
      expect(tl.y, size.join()).toBeLessThan(wide ? 0 : 0.06); expect(bl.y, size.join()).toBeGreaterThan(wide ? 1 : 0.94);
    }
  });
  it("fährt am Telefon an ihm vorbei, statt ihn vor dem Bild zu haben", () => { for (const size of PHONES) expect(seenAt(frame(size), 1, him(0, 1.1)).far, size.join()).toBeLessThan(0); });
  it("fängt im Zimmer an, hört davor auf und springt dazwischen nicht", () => {
    for (const size of ALL) {
      const seat = (into: number) => workSeat(frame(size), into), steps = Array.from({ length: 21 }, (_, n) => seat(n / 20)), whole = Math.hypot(...steps[20].eye.map((value, k) => value - steps[0].eye[k]));
      for (const [got, want] of [[seat(0), workRoom(frame(size))], [seat(1), workScreen(frame(size))]]) { got.eye.forEach((value, k) => expect(value).toBeCloseTo(want.eye[k])); expect(got.yaw).toBeCloseTo(want.yaw); expect(got.pitch).toBeCloseTo(want.pitch); expect(got.fov).toBeCloseTo(want.fov); }
      steps.slice(1).forEach(({ eye }, n) => expect(Math.hypot(...eye.map((value, k) => value - steps[n].eye[k])), `${size.join()} ${n}`).toBeLessThan(whole * 0.2));
    }
  });
  it("neigt sich im Zimmer mit, vor dem Schirm steht das Bild still", () => {
    const size = frame(DESKS[0]); expect(workSeat(size, 0, 1).eye[0]).not.toBeCloseTo(workSeat(size, 0).eye[0], 3); expect(workSeat(size, 1, 1)).toEqual(workSeat(size, 1));
  });
});
