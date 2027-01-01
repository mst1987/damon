import { describe, expect, it } from "vitest";

import { OUTFITS, type Hands, type OutfitName } from "@/components/kleider";
import { TRICK_MS, type Trick } from "@/components/nummern";
import { Motion } from "@/figur3d/bewegung";
import { STRIDE, type Mesh } from "@/figur3d/formen";
import { armTo, bendOf, bodyGap, handTurn, headFrame, headGap, HOME, lookAt, shoulderOf, wristOf, type Look, type Moment, type Pose } from "@/figur3d/haltung";
import { sew } from "@/figur3d/kleider";
import { buildParts } from "@/figur3d/koerper";
import { cross, dot, length, sub, times, type V3 } from "@/figur3d/mathe";
import { PROPS, PUFFS, type PropName } from "@/figur3d/requisiten";

/**
 * Was an einem gezeichneten Körper am schnellsten falsch aussieht: Daumen auf
 * der verkehrten Seite, verdrehte Unterarme, Arme im Bauch, Dinge, die aus dem
 * Nichts wachsen. Links ist vom Betrachter aus gemeint, also seine rechte Hand.
 */

const TRICKS = Object.keys(TRICK_MS) as Trick[], SIDES = [-1, 1] as const;
const moment = (change: Partial<Moment>): Moment => ({ mood: "bereit", trick: null, since: 0, lasts: 1, time: 3.1, walk: 0, step: 0, pace: 0, facing: -1, gaze: { x: 0, y: 0 }, ...change });
const at = (trick: Trick, share: number, facing: -1 | 1 = -1) => { const lasts = TRICK_MS[trick] / 1000; return lookAt(moment({ trick, since: lasts * share, lasts, facing })); };
/** Wohin Daumen und Handrücken dieser Hand zeigen, und wo Ellbogen und Handgelenk sind. */
function handOf(pose: Pose, side: -1 | 1) {
  const shoulder = shoulderOf(side), { joint, end } = armTo(shoulder, wristOf(pose, side, headFrame(pose)), side, side < 0 ? pose.lElbow : pose.rElbow);
  return { joint, end, ...handTurn(sub(end, joint), bendOf(shoulder, joint, end), side, side < 0 ? pose.lp : pose.rp) };
}
const corners = ({ data }: Mesh): V3[] => Array.from({ length: data.length / STRIDE }, (_, index): V3 => [data[index * STRIDE], data[index * STRIDE + 1], data[index * STRIDE + 2]]);
const volume = (mesh: Mesh) => { const all = corners(mesh); let sum = 0; for (let k = 0; k < mesh.index.length; k += 3) { const [a, b, c] = [0, 1, 2].map((step) => all[mesh.index[k + step]]); sum += dot(a, cross(b, c)) / 6; } return sum; };

describe("Die Hände", () => {
  it("haben bei hängenden Armen den Daumen vorn und den Handrücken aussen", () => {
    for (const side of SIDES) {
      const { thumb, back } = handTurn([0, -1, 0], [0, 0, 1], side, 0);
      expect(thumb[2]).toBeCloseTo(1);
      expect(back[0] * side).toBeCloseTo(1);
      // Nach innen gedreht zeigt der Handrücken nach vorn, nach aussen gedreht die Handfläche.
      expect(handTurn([0, -1, 0], [0, 0, 1], side, Math.PI / 2).back[2]).toBeCloseTo(1);
      expect(handTurn([0, -1, 0], [0, 0, 1], side, -Math.PI / 2).back[2]).toBeCloseTo(-1);
    }
  });

  it("lassen sich nicht weiter drehen, als ein Unterarm es kann", () => {
    expect(handTurn([0, -1, 0], [0, 0, 1], 1, 9)).toEqual(handTurn([0, -1, 0], [0, 0, 1], 1, 1.6));
  });

  it("haben den Daumen neben dem Zeigefinger", () => {
    const parts = buildParts(), top = (mesh: Mesh) => corners(mesh).reduce((best, one) => (one[1] > best[1] ? one : best)), far = (mesh: Mesh, side: number) => corners(mesh).reduce((best, one) => (one[0] * side > best[0] * side ? one : best));
    // Der gestreckte Finger liegt auf der Daumenseite, der Daumen selbst sitzt tiefer als die Finger.
    expect(top(parts.pointL)[0]).toBeLessThan(-2);
    expect(top(parts.pointR)[0]).toBeGreaterThan(2);
    expect(far(parts.openL, -1)[1]).toBeLessThan(16);
    expect(far(parts.openL, 1)[1]).toBeGreaterThan(20);
    for (const shape of ["fist", "open", "point", "grip"] as const) expect(volume(parts[`${shape}R`])).toBeCloseTo(volume(parts[`${shape}L`]), 0);
  });

  it("zeigen uns beim Winken die Handfläche, mit dem Daumen zum Kopf", () => {
    for (const facing of SIDES) {
      const { back, thumb } = handOf(at("winken", 0.5, facing).pose, facing === -1 ? -1 : 1);
      expect(back[2]).toBeLessThan(-0.3);
      expect(thumb[0] * facing).toBeLessThan(-0.3);
    }
  });

  it("liegen beim Tippen und an der Pfanne mit der Fläche nach unten, unter der Hantel nach oben", () => {
    const types = lookAt(moment({ mood: "arbeitet" })).pose;
    for (const side of SIDES) expect(handOf(types, side).back[1]).toBeGreaterThan(0.7);
    expect(handOf(at("pfanne", 0.15).pose, 1).back[1]).toBeGreaterThan(0.6);
    expect(handOf(at("hantel", 0.11).pose, -1).back[1]).toBeLessThan(-0.4);
  });

  it("halten Becher, Buch, Kamera und Controller mit dem Daumen oben", () => {
    for (const [trick, share, sides] of [["kaffee", 0.14, [1]], ["buch", 0.3, [-1, 1]], ["foto", 0.1, [-1, 1]], ["zockt", 0.4, [-1, 1]]] as const) {
      const { pose } = at(trick, share);
      for (const side of sides) { const { thumb, back } = handOf(pose, side); expect(thumb[1], `${trick} ${side}`).toBeGreaterThan(0.45); expect(back[0] * side, `${trick} ${side}`).toBeGreaterThan(0.2); }
    }
  });

  it("spielen auf jeder Seite der Bühne rechts herum Gitarre", () => {
    for (const facing of SIDES) {
      const { pose, props } = at("gitarre", 0.5, facing), guitar = props!.find(({ name }) => name === "gitarre")!;
      // Der Hals zeigt nach rechts oben, die linke Hand (für uns rechts) greift dort, die rechte schlägt unten an.
      expect(guitar.turn[2]).toBeLessThan(-0.8);
      expect(pose.ry).toBeGreaterThan(pose.ly);
      expect(pose.rx).toBeGreaterThan(20);
      expect(guitar.flip ?? false).toBe(false);
    }
  });
});

describe("Die Arme", () => {
  /** Eine Nummer in Echtzeit, sechzig Bilder je Sekunde, danach kommt er zur Ruhe. */
  function play(trick: Trick, hands: Hands, facing: -1 | 1, see: (look: Look, since: number) => void, stop = Infinity) {
    const body = new Motion(), lasts = TRICK_MS[trick] / 1000, wish = (since: number) => ({ mood: "bereit" as const, trick: since < lasts && since < stop ? trick : null, since, lasts, time: 20 + since, facing, gaze: { x: 0, y: 0 }, hands });
    body.settle(moment({ time: 20, facing, hands }));
    for (let frame = 1; frame <= (Math.min(lasts, stop) + 1.6) * 60; frame += 1) see(body.update(wish(frame / 60), 1 / 60), frame / 60);
  }
  const wrist = ({ pose, tuck, elbows }: Look, side: -1 | 1) => { const k = side < 0 ? 0 : 1; return { ...armTo(shoulderOf(side), wristOf(pose, side, headFrame(pose), tuck![k]), side, elbows![k]), tucked: tuck![k] }; };

  it.each(Object.keys(HOME) as Hands[])("stecken nie im Bauch oder im Kopf, von den Händen in Ruhe (%s) bis zurück", (hands) => {
    for (const trick of TRICKS) for (const facing of SIDES) play(trick, hands, facing, (look, since) => {
      for (const side of SIDES) {
        const { joint, end, tucked } = wrist(look, side), name = `${trick} ${since.toFixed(2)} ${side}`;
        if (tucked === 0) expect(bodyGap(end, 6), name).toBeGreaterThan(0.97);
        expect(bodyGap(joint), name).toBeGreaterThan(0.86);
        expect(headGap(end, headFrame(look.pose)), name).toBeGreaterThan(1);
      }
    });
  });

  it("gehen nur durch den Eingriff in die Tasche, mit geschlossener Hand", () => {
    for (const hands of ["bauch", "seite", "kittel"] as const) for (const trick of ["winken", "redet", "kaffee", "schwindlig"] as const) {
      const { door, at: inside } = HOME[hands], before = [1, 1];
      let out = 0, back = 0;
      play(trick, hands, -1, (look) => SIDES.forEach((side, k) => {
        const { pose } = look, tucked = look.tuck![k], hand: V3 = side < 0 ? [-pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz];
        if (tucked > 0) expect(look[side < 0 ? "left" : "right"]).toBe("fist");
        // Halb darin ist sie nur auf dem Weg zwischen Eingriff und Tasche.
        if (tucked > 0 && tucked < 1) { const way = sub(inside, door!), along = dot(sub(hand, door!), way) / dot(way, way); expect(length(sub(sub(hand, door!), times(way, along)))).toBeLessThan(1.5); }
        if (before[k] > 0 && tucked === 0) { out += 1; expect(length(sub(hand, door!))).toBeLessThan(8); }
        if (before[k] === 0 && tucked > 0) { back += 1; expect(length(sub(hand, door!))).toBeLessThan(8); }
        before[k] = tucked;
      }));
      expect(out, `${hands} ${trick}`).toBeGreaterThan(0);
      expect(back).toBe(out);
    }
  });

  it("bekommen Grosses nur aus einem Wölkchen, und es verschwindet auch wieder in einem", () => {
    for (const trick of ["kaffee", "tippt", "hantel", "ball", "zockt", "gitarre", "buch", "pfanne", "giesst"] as const) for (const stop of [Infinity, TRICK_MS[trick] / 2000]) {
      const clouds = new Set<PropName>();
      let held = 0, last: Look["props"] = [];
      play(trick, "bauch", -1, ({ props = [] }) => {
        for (const { name, grown = 1, puff } of props.filter((one) => one.name in PUFFS)) {
          held += 1;
          if (grown < 1) expect(puff, `${trick} ${name}`).toBeDefined();
          if (puff !== undefined) clouds.add(name);
        }
        last = props;
      }, stop);
      expect(held, trick).toBeGreaterThan(60);
      expect(clouds.size, trick).toBe(1);
      expect(last, trick).toEqual([]);
    }
  });
});

describe("Kleider und Dinge", () => {
  it.each(Object.keys(OUTFITS) as OutfitName[])("%s: alles ist rundum geschlossen und passt in einen Puffer", (name) => {
    const { torso, head, cuff } = sew(OUTFITS[name]);
    for (const mesh of [torso, head, cuff]) {
      if (!mesh) continue;
      expect(mesh.data.every(Number.isFinite)).toBe(true);
      expect(mesh.data.length / STRIDE).toBeLessThan(65536);
      expect(volume(mesh)).toBeGreaterThan(0);
    }
  });

  it.each(Object.keys(PROPS) as PropName[])("%s zeigt die richtige Seite nach aussen", (name) => {
    const mesh = PROPS[name]();
    expect(mesh.data.every(Number.isFinite)).toBe(true);
    expect(volume(mesh)).toBeGreaterThan(0);
  });

  it("halten den Controller richtig herum: die Knöpfe oben, die Griffe zu ihm", () => {
    const all = corners(PROPS.controller()), low = all.reduce((best, one) => (one[2] < best[2] ? one : best)), high = all.reduce((best, one) => (one[1] > best[1] ? one : best));
    expect(low[1]).toBeLessThan(0);
    expect(Math.abs(low[0])).toBeGreaterThan(18);
    expect(high[2]).toBeGreaterThan(-2);
    // Zu ihm hin ist -z. Gekippt wird er nur so weit, dass man die Knöpfe auch von vorn sieht.
    const [nod] = at("zockt", 0.4).props!.find(({ name }) => name === "controller")!.turn;
    expect(nod).toBeGreaterThan(0);
    expect(nod).toBeLessThan(0.6);
  });
});
