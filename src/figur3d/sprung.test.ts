import { describe, expect, it } from "vitest";
import { Motion } from "@/figur3d/bewegung";
import { ankleOf, hipOf, legsOf, legTo, SIDES, tailLine, type Look, type Pose } from "@/figur3d/haltung";
import { JOINTS } from "@/figur3d/koerper";
import { add, length, point, sub, type V3 } from "@/figur3d/mathe";
import { spineOf } from "@/figur3d/rumpf";
import { creepTo, edgeOf, Mount, type Rise } from "@/figur3d/sprung";
import { SEAT, sitting } from "@/figur3d/taetigkeit";
import { CALM, jolts, LEAPS, standing, wish } from "@/test/figur";

const FRAME = 1 / 60, SOFA = 50;
type Seen = { at: V3; look: Look; mount: Mount; body: Motion; time: number };
/** Setzt ihn hin oder lässt ihn aufstehen, auf seiner kleinen Bühne: Er schaut nach +z, der Sitz ist hinter ihm. */
function mounts(body: Motion, way: Rise, from: V3, to: V3, see: (one: Seen) => void, time = 0): number {
  const mount = new Mount(way); let at: V3 = from;
  for (; !mount.done; time += FRAME) {
    mount.t += FRAME;
    const z = from[2] + (to[2] - from[2]) * mount.gone, look = body.update(wish({ time }), FRAME, 0, { heading: 0, rest: 0, by: { x: 0, z: z - at[2] }, small: true, what: "hüpft", shape: (look) => mount.shape(look, time) });
    at = [0, from[1] + mount.high(body.shown.hip), z]; see({ at, look, mount, body, time });
  }
  return time;
}
/** Er sitzt ruhig auf dem Polster. */
function seated() { const body = standing(); for (let n = 0; n < 120; n += 1) body.update(wish({ time: n * FRAME }), FRAME, 0, { heading: 0, rest: 0, what: "sitzt", shape: (look) => sitting(look, n * FRAME) }); return body; }
/** Er steht ruhig vor dem Polster, mit dem Rücken dazu. */
function ready() { const body = standing(); for (let n = 0; n < 90; n += 1) body.update(wish({ time: n * FRAME }), FRAME, 0, { heading: 0, rest: 0 }); return body; }
const FAR = SEAT.ahead + 20, down: Rise = { rise: -SOFA, far: FAR, seat: true }, up: Rise = { rise: SOFA, far: FAR, seat: true };
const sits = (see: (one: Seen) => void, body = ready()) => mounts(body, up, [0, 0, FAR], [0, SOFA, 0], see), rises = (see: (one: Seen) => void, body = seated()) => mounts(body, down, [0, SOFA, 0], [0, 0, FAR], see, 2);
/** Wie tief der Schweif höchstens im Polster steckt: unter der Fläche und zugleich hinter der Kante. */
const buried = (at: V3, pose: Pose) => Math.max(...tailLine(JOINTS.tail, pose, 22).map((one) => { const [, y, z] = add(at, point(spineOf(pose).hips, one)); return Math.min(SOFA - y, SEAT.ahead - z); }));
const pelvis = ({ at, look }: Seen) => add(at, point(spineOf(look.pose).hips, JOINTS.hip)), sole = ({ at, look: { pose } }: Seen, side: -1 | 1) => at[1] + (side < 0 ? pose.lfy : pose.rfy);

describe("Hinsetzen und aufstehen", () => {
  it("geht ohne Ruck, hinauf wie herunter", () => {
    for (const [name, go] of [["hinsetzen", sits], ["aufstehen", rises]] as const) { const { wrong, seen } = jolts(name, CALM); go(({ look, at }) => seen(look, at)); expect(wrong).toEqual([]); }
  });

  it("ist kein Sprung: Das Becken kommt kaum höher, als er am Ende sitzt", () => {
    for (const go of [sits, rises]) {
      const high: number[] = []; go((one) => void high.push(pelvis(one)[1]));
      expect(Math.max(...high)).toBeLessThan(Math.max(high[0], high[high.length - 1]) + 4);
    }
  });

  it("beugt sich vor, bevor es losgeht, und sitzt am Ende aufrecht", () => {
    const seen: { gone: number; lean: number }[] = []; sits(({ mount, look }) => void seen.push({ gone: mount.gone, lean: look.pose.lean }));
    expect(Math.max(...seen.filter(({ gone }) => gone < 0.05).map(({ lean }) => lean))).toBeGreaterThan(0.3);
    expect(Math.abs(seen[seen.length - 1].lean)).toBeLessThan(0.12);
  });

  it("lässt die Füsse stehen, solange sie tragen, und nie im Boden", () => {
    for (const go of [sits, rises]) {
      let before: Seen | null = null;
      go((one) => {
        for (const side of SIDES) {
          expect(sole(one, side)).toBeGreaterThan(-3);
          const foot = one.body.feet[side < 0 ? 0 : 1];
          if (before?.mount.stands && one.mount.stands && !foot.swing) { const was = ankleOf(before.look.pose, side), now = ankleOf(one.look.pose, side); if (now[1] < 9.5 && was[1] < 9.5) expect(Math.abs(now[2] + one.at[2] - was[2] - before.at[2])).toBeLessThan(0.6); }
        }
        before = { ...one, look: { ...one.look, pose: { ...one.look.pose } } };
      });
    }
  });

  it("streckt dabei kein Bein weiter, als es lang ist, und beugt kein Knie nach hinten", () => {
    for (const go of [sits, rises]) go(({ look: { pose }, mount }) => {
      for (const side of SIDES) {
        const hip = hipOf(pose, side), ankle = ankleOf(pose, side), { joint, end } = legTo(hip, ankle, side, pose.seat), [thigh, shin] = legsOf(Math.min(1, Math.max(0, pose.seat)));
        if (mount.stands) expect(length(sub(ankle, hip))).toBeLessThan(thigh + shin + 2.5);
        // Das Knie liegt vor der Linie von der Hüfte zum Knöchel.
        const t = Math.min(1, Math.max(0, (hip[1] - joint[1]) / Math.max(1, hip[1] - end[1]))); expect(joint[2]).toBeGreaterThan(hip[2] + (end[2] - hip[2]) * t - 1.5);
      }
    });
  });

  it("hebt den Schweif über die Kante, statt ihn hindurchzuziehen", () => {
    rises(({ at, look: { pose } }) => expect(buried(at, pose)).toBeLessThan(5));
    // Zum Hinsetzen kommt er rückwärts heran, und schon dabei geht der Schweif hoch.
    const body = ready(); let at = FAR + 40, speed = 0, time = 0;
    for (; at - FAR > 0.3; time += FRAME) { speed = creepTo(speed, at - FAR, FRAME); at -= speed * FRAME; const { pose } = body.update(wish({ time }), FRAME, 0, { heading: 0, rest: 0, by: { x: 0, z: -speed * FRAME }, small: true }); expect(buried([0, 0, at], pose)).toBeLessThan(5); }
    sits(({ at, look: { pose } }) => expect(buried(at, pose)).toBeLessThan(5), body);
  });

  it("stützt die Hände auf das Polster, während das Becken hinübergeht", () => {
    sits(({ at, look: { pose }, mount }) => {
      if (mount.gone < 0.1 || mount.gone > 0.5) return;
      const { chest } = spineOf(pose);
      for (const hand of [[pose.lx, pose.ly, pose.lz], [pose.rx, pose.ry, pose.rz]] as V3[]) { const [, y, z] = add(at, point(chest, hand)); expect(y).toBeGreaterThan(SOFA + 4); expect(y).toBeLessThan(SOFA + 20); expect(z).toBeLessThan(SEAT.ahead + 6); }
    });
  });

  it("hüpft nur auf eine Stufe, und kommt mit beiden Füssen darauf an", () => {
    for (const rise of [30, -30]) {
      const body = ready(), { wrong, seen } = jolts(`Stufe ${rise}`, LEAPS); let last: Seen | null = null;
      mounts(body, { rise, far: 46, seat: false }, [0, Math.max(0, -rise), 0], [0, Math.max(0, rise), 46], (one) => { seen(one.look, one.at); last = one; });
      expect(wrong).toEqual([]);
      for (const side of SIDES) expect(Math.abs(sole(last!, side) - Math.max(0, rise))).toBeLessThan(1);
    }
  });
});

describe("An die Kante", () => {
  it("steht er mit den Waden am Sitz, und nie weiter weg als von wo er kommt", () => {
    const [x, z] = edgeOf([0, 84], [0, 0], "seat"); expect(x).toBe(0); expect(z).toBe(FAR);
    expect(edgeOf([0, 30], [0, 0], "seat")).toEqual([0, 30]);
    expect(edgeOf([0, 0.84], [0, 0], "seat", 0.01)[1]).toBeCloseTo(FAR / 100);
  });
  it("tritt er rückwärts nicht über den Platz hinaus: Die Fersen kommen nicht unter das Sofa", () => {
    for (let more = 12; more < 70; more += 7) {
      const body = ready(), home = Math.min(...body.feet.map(({ z }) => z)); let left = more, speed = 0;
      for (let n = 0; n < 200; n += 1) {
        speed = left > 0.3 ? creepTo(speed, left, FRAME) : 0; const far = Math.min(left, speed * FRAME); left -= far;
        body.update(wish({ time: n * FRAME }), FRAME, 0, { heading: 0, rest: 0, by: { x: 0, z: -far }, small: true });
        for (const { z } of body.feet) expect(z + left).toBeGreaterThan(home - 5);
      }
    }
  });
  it("kommen die Schrittchen zur Ruhe, ohne darüber hinauszugehen", () => {
    let left = 44, speed = 0, time = 0;
    for (; left > 0.5 && time < 3; time += FRAME) { speed = creepTo(speed, left, FRAME); left -= speed * FRAME; }
    expect(time).toBeLessThan(1.8); expect(left).toBeGreaterThan(-0.5); expect(speed).toBeLessThan(16);
  });
});

describe("Im Sitzen", () => {
  it("liegt der Schweif auf dem Polster", () => {
    const body = seated();
    for (let n = 120; n < 600; n += 1) { const { pose } = body.update(wish({ time: n * FRAME }), FRAME, 0, { heading: 0, rest: 0, what: "sitzt", shape: (look) => sitting(look, n * FRAME) }); expect(buried([0, SOFA, 0], pose)).toBeLessThan(1); }
  });

  it("hängen die Fersen vor dem Polster, und die Hände liegen auf den Oberschenkeln", () => {
    const body = seated();
    for (let n = 120; n < 600; n += 1) {
      const { pose } = body.update(wish({ time: n * FRAME }), FRAME, 0, { heading: 0, rest: 0, what: "sitzt", shape: (look) => sitting(look, n * FRAME) }), { chest, hips } = spineOf(pose);
      for (const side of SIDES) {
        const hip = hipOf(pose, side), { joint, end } = legTo(hip, ankleOf(pose, side), side, pose.seat); expect(end[2]).toBeGreaterThan(SEAT.ahead + 12); expect(hips).toBeDefined();
        const hand = point(chest, side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz]); expect(hand[2]).toBeLessThan(joint[2]); expect(hand[1]).toBeGreaterThan(hip[1] + 5); expect(hand[1]).toBeLessThan(hip[1] + 16);
      }
    }
  });
});
