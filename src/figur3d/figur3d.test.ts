import { describe, expect, it } from "vitest";

import { TRICK_MS, type Trick } from "@/components/nummern";
import { around, Motion } from "@/figur3d/bewegung";
import { STRIDE, type Mesh } from "@/figur3d/formen";
import { airtime, ankleOf, armTo, besideHead, headFrame, headGap, hipOf, leapAt, legTo, lookAt, REST, tailLine, type Look, type Moment, type Pose } from "@/figur3d/haltung";
import { BONES, buildParts, JOINTS } from "@/figur3d/koerper";
import { chain, cross, dot, length, move, point, sub, turn, undo, type V3 } from "@/figur3d/mathe";
import type { Mood } from "@/lib/plan";

const MOODS: Mood[] = ["bereit", "arbeitet", "erinnert", "fertig", "schlaeft"];
const TRICKS = Object.keys(TRICK_MS) as Trick[];
const moment = (change: Partial<Moment>): Moment => ({ mood: "bereit", trick: null, since: 0, lasts: 1, time: 3.1, walk: 0, step: 0, pace: 0.5, facing: -1, gaze: { x: 0, y: 0 }, ...change });

/** Jede Stimmung, jede Nummer zu jeder Zeit, und der Gang. */
function everyPose(): { name: string; pose: Pose }[] {
  const found: { name: string; pose: Pose }[] = [];
  for (const facing of [-1, 1] as const) {
    for (const mood of MOODS) {
      for (let time = 0; time < 2; time += 0.17) found.push({ name: `${mood} ${facing}`, pose: lookAt(moment({ mood, time, facing, gaze: { x: Math.sin(time * 5), y: Math.cos(time * 7) } })).pose });
      for (const trick of TRICKS) {
        const lasts = TRICK_MS[trick] / 1000;
        for (let since = 0; since <= lasts; since += lasts / 24) found.push({ name: `${mood} ${trick} ${(since / lasts).toFixed(2)} ${facing}`, pose: lookAt(moment({ mood, trick, since, lasts, time: 4 + since, facing })).pose });
      }
    }
    for (let step = 0; step < 1; step += 0.06) for (const walk of [-1, 1] as const) found.push({ name: `geht ${walk} ${facing}`, pose: lookAt(moment({ walk, step, facing })).pose });
  }
  return found;
}

const corner = ({ data }: Mesh, index: number): V3 => [data[index * STRIDE], data[index * STRIDE + 1], data[index * STRIDE + 2]];

describe("Damons Körper", () => {
  const parts = Object.entries(buildParts());

  it.each(parts)("%s ist rundum geschlossen und zeigt die richtige Seite nach aussen", (_, mesh) => {
    expect(mesh.data.every(Number.isFinite)).toBe(true);
    expect(Math.max(...mesh.index)).toBeLessThan(mesh.data.length / STRIDE);
    // Sind alle Dreiecke aussen richtig herum, ist der Rauminhalt positiv.
    let volume = 0;
    for (let at = 0; at < mesh.index.length; at += 3) {
      const [a, b, c] = [0, 1, 2].map((step) => corner(mesh, mesh.index[at + step]));
      volume += dot(a, cross(b, c)) / 6;
    }
    expect(volume).toBeGreaterThan(0);
  });

  it("hat Richtungen der Länge eins, für das Licht und für die Kontur", () => {
    for (const [, { data }] of parts) {
      for (let at = 0; at < data.length; at += STRIDE) {
        for (const from of [at + 3, at + 6]) expect(Math.hypot(data[from], data[from + 1], data[from + 2])).toBeCloseTo(1, 2);
      }
    }
  });
});

describe("Haltungen", () => {
  const poses = everyPose();

  it("sind immer Zahlen", () => {
    for (const { name, pose } of poses) for (const [key, value] of Object.entries(pose)) expect(Number.isFinite(value), `${name}: ${key}`).toBe(true);
  });

  it("lassen keine Hand im Kopf stecken", () => {
    for (const { name, pose } of poses) {
      const head = headFrame(pose);
      for (const side of [-1, 1] as const) {
        const wanted: V3 = side < 0 ? [pose.lx, pose.ly, pose.lz] : [pose.rx, pose.ry, pose.rz];
        const shoulder: V3 = [JOINTS.shoulder[0] * side, JOINTS.shoulder[1], JOINTS.shoulder[2]];
        const { end } = armTo(shoulder, besideHead(wanted, head), side, side < 0 ? pose.lElbow : pose.rElbow);
        expect(headGap(end, head), `${name}, Hand ${side}`).toBeGreaterThan(1);
      }
    }
  });

  it("bleiben mit den Sohlen auf dem Boden oder darüber", () => {
    for (const { name, pose } of poses) for (const sole of [pose.lfy, pose.rfy]) expect(sole, name).toBeGreaterThanOrEqual(0);
  });

  it("gibt es auch im Spiegel", () => {
    const [left, right] = ([-1, 1] as const).map((facing) => lookAt(moment({ mood: "erinnert", facing })));
    expect(right.pose.rx).toBeCloseTo(-left.pose.lx);
    expect(right.pose.yaw).toBeCloseTo(-left.pose.yaw);
    expect(right.pose.tailSide).toBe(-1);
    expect([right.left, right.right]).toEqual([left.right, left.left]);
  });

  it("schauen dorthin, wo getippt wurde, egal auf welcher Seite er steht", () => {
    for (const facing of [-1, 1] as const) {
      const still = lookAt(moment({ facing })).pose, looking = lookAt(moment({ facing, gaze: { x: 1, y: 0 } })).pose;
      expect(looking.turn).toBeGreaterThan(still.turn);
      expect(looking.eyeX).toBeGreaterThan(still.eyeX);
    }
  });

  it("wenden ihn beim Gehen dorthin, wo er hingeht", () => {
    for (const facing of [-1, 1] as const) {
      expect(lookAt(moment({ walk: 1, facing })).pose.yaw).toBeGreaterThan(1);
      expect(lookAt(moment({ walk: -1, facing })).pose.yaw).toBeLessThan(-1);
    }
  });
});

describe("Gelenke", () => {
  it("bringen die Hand ans Ziel, ohne die Knochen zu dehnen", () => {
    const shoulder: V3 = [-27, 75, -1];
    for (const hand of [[-15, 49, 20], [-67, 93, 14], [-300, 200, 90]] as V3[]) {
      const { joint, end } = armTo(shoulder, hand, -1);
      expect(length(sub(joint, shoulder))).toBeCloseTo(BONES.upperArm, 3);
      expect(length(sub(end, joint))).toBeCloseTo(BONES.lowerArm, 1);
    }
    const near = armTo(shoulder, [-40, 60, 25], -1).end;
    expect(length(sub(near, [-40, 60, 25]))).toBeLessThan(0.01);
  });

  it("beugen die Knie nach vorn", () => {
    expect(legTo([-15, 28, 0], [-17, 13.4, 0], -1).joint[2]).toBeGreaterThan(3);
  });

  it("führen den Schweif auf die Seite, auf der er liegen soll", () => {
    const tip = (tailSide: number) => tailLine(JOINTS.tail, { ...REST, tailSide }, 12).at(-1)!;
    expect(tip(1)[0]).toBeGreaterThan(50);
    expect(tip(-1)[0]).toBeLessThan(-50);
  });

  it("finden aus jeder Drehung zurück", () => {
    const head = chain(move(3, -4, 5), turn(0.4, -1.2, 0.3)), at: V3 = [7, 8, 9];
    undo(head, point(head, at)).forEach((value, axis) => expect(value).toBeCloseTo(at[axis], 4));
  });
});

describe("Springen", () => {
  it("folgt der Schwerkraft: kein Absprung ohne Knie, und oben wird er langsam", () => {
    const down = 0.24, height = 40, fly = airtime(height), at = (t: number) => leapAt(down + t * fly, height, down).y;
    expect(leapAt(down * 0.6, height, down).knees).toBeGreaterThan(0.9);
    expect(at(0)).toBeCloseTo(0);
    expect(at(0.5)).toBeCloseTo(height);
    expect(at(1)).toBeCloseTo(0);
    // Überall im Flug dieselbe Beschleunigung.
    const falls = [0.2, 0.5, 0.8].map((t) => at(t + 0.1) + at(t - 0.1) - 2 * at(t));
    for (const fall of falls) expect(fall).toBeCloseTo(falls[0], 5);
    expect(leapAt(down + fly + 0.085, height, down).knees).toBeGreaterThan(0.9);
  });
});

describe("Bewegung", () => {
  type Wish = Omit<Moment, "walk" | "step" | "pace">;
  const wish = (change: Partial<Wish>): Wish => ({ mood: "bereit", trick: null, since: 0, lasts: 1, time: 0, facing: -1, gaze: { x: 0, y: 0 }, ...change });
  /** Lässt ihn leben, sechzig Bilder je Sekunde, und schaut in jedem hin. `way` ist sein Weg je Sekunde. */
  function live(body: Motion, seconds: number, change: Partial<Wish>, see: (look: Look, at: number) => void = () => {}, way = 0) {
    for (let frame = 1; frame <= seconds * 60; frame += 1) {
      const at = frame / 60, lasts = change.trick ? TRICK_MS[change.trick] / 1000 : 1;
      see(body.update(wish({ ...change, trick: change.trick && at < lasts ? change.trick : null, since: at, lasts, time: (change.time ?? 0) + at }), 1 / 60, way / 60), at);
    }
  }
  const standing = () => { const body = new Motion(); body.settle(moment({ time: 0 })); live(body, 1, {}); return body; };
  const planted = (body: Motion) => body.feet.map(({ x, z, yaw, swing }) => (swing && swing.t > 0 ? null : { x, z, yaw }));

  it("tritt beim Umdrehen um: Was steht, rutscht nicht, und nur ein Fuss ist in der Luft", () => {
    const body = standing();
    let before = planted(body), steps = 0, turned = 0;
    live(body, 7.5, { trick: "dom" }, ({ pose }) => {
      const now = planted(body);
      expect(now.filter((foot) => foot === null).length).toBeLessThan(2);
      now.forEach((foot, side) => {
        const last = before[side];
        if (foot && last) expect(Math.hypot(foot.x - last.x, foot.z - last.z) + Math.abs(foot.yaw - last.yaw)).toBeLessThan(1e-9);
        if (!foot && last) steps += 1;
      });
      before = now;
      turned = Math.max(turned, Math.abs(around(pose.yaw - REST.yaw)));
    });
    expect(turned).toBeGreaterThan(2.7);
    // Hin und zurück, jedes Mal mit ein paar Schritten.
    expect(steps).toBeGreaterThanOrEqual(6);
    expect(steps).toBeLessThanOrEqual(12);
    // Am Ende steht er wieder, wie er stand.
    expect(around(body.now.yaw - REST.yaw)).toBeCloseTo(0, 1);
    for (const { x, yaw, side } of body.feet) {
      expect(Math.abs(x - 17.5 * side)).toBeLessThan(7);
      expect(Math.abs(around(yaw - REST.yaw - 0.16 * side))).toBeLessThan(0.4);
    }
  });

  it("dreht den Kopf vor dem Körper, aber nie weiter als ans Ziel", () => {
    const body = standing(), start = body.now.yaw;
    live(body, 1.6, { trick: "dom" }, ({ pose }, at) => {
      const head = pose.yaw + pose.turn - start, trunk = pose.yaw - start;
      if (at > 0.3 && at < 0.8) expect(head - trunk).toBeGreaterThan(0.25);
      expect(head).toBeLessThan(3.2);
    });
  });

  it("geht, ohne zu gleiten: Der stehende Fuss bleibt liegen, während die Bühne weiterzieht", () => {
    for (const speed of [90, 220, -220]) {
      const body = standing();
      live(body, 0.6, {}, undefined, speed);
      let before = planted(body), steps = 0;
      live(body, 1.5, { time: 1 }, ({ pose }) => {
        const now = planted(body);
        expect(Math.sign(pose.yaw)).toBe(Math.sign(speed));
        now.forEach((foot, side) => {
          const last = before[side];
          if (foot && last) { expect(foot.x - last.x).toBeCloseTo(-speed / 60, 6); expect(foot.z).toBe(last.z); }
          if (!foot && last) steps += 1;
        });
        before = now;
      }, speed);
      expect(steps).toBeGreaterThan(2);
    }
  });

  it("hält jeden stehenden Fuss am Boden: Kein Bein ist zu kurz, auch nicht beim Torkeln", () => {
    for (const trick of ["dom", "schwindlig", "niesen", "klopfen", "draengeln", "gaehnen"] as const) {
      const body = standing();
      live(body, TRICK_MS[trick] / 1000, { trick }, ({ pose }, at) => {
        for (const foot of body.feet) {
          if (foot.swing) continue;
          const ankle = ankleOf(pose, foot.side), { end } = legTo(hipOf(pose, foot.side), ankle, foot.side);
          expect(length(sub(end, ankle)), `${trick} ${at.toFixed(2)}`).toBeLessThan(0.8);
        }
      });
    }
  });

  it("landet nach dem Salto auf den Füssen", () => {
    const body = standing();
    let high = 0, upside = false;
    live(body, 2, { trick: "salto" }, ({ pose }) => { high = Math.max(high, pose.y); upside ||= Math.cos(pose.pitch) < -0.9; });
    expect(high).toBeGreaterThan(75);
    expect(upside).toBe(true);
    expect(body.now.y).toBeCloseTo(0, 1);
    expect(around(body.now.pitch)).toBeCloseTo(0, 1);
  });

  it("kommt nach jeder Nummer zur Ruhe", () => {
    for (const trick of TRICKS) {
      const body = standing();
      live(body, TRICK_MS[trick] / 1000 + 1.6, { trick });
      const goal = lookAt(moment({ time: TRICK_MS[trick] / 1000 + 1.6 })).pose;
      for (const key of ["y", "hip", "lx", "ly", "lz", "rx", "ry", "nod", "tilt", "lean", "phones", "yoyo"] as const) expect(Math.abs(body.now[key] - goal[key]), `${trick}: ${key}`).toBeLessThan(1.6);
    }
  });

  it("übersteht eine lange Pause", () => {
    const body = standing(), { pose } = body.update(wish({ trick: "tanzen", since: 1, lasts: 3, time: 90 }), 30);
    for (const [key, value] of Object.entries(pose)) expect(Math.abs(value), key).toBeLessThan(400);
  });
});
