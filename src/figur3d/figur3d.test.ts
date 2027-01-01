import { describe, expect, it } from "vitest";

import { TRICK_MS, type Trick } from "@/components/nummern";
import { STRIDE, type Mesh } from "@/figur3d/formen";
import { armTo, besideHead, headFrame, headGap, legTo, lookAt, REST, Springs, tailLine, type Moment, type Pose } from "@/figur3d/haltung";
import { BONES, buildParts, JOINTS } from "@/figur3d/koerper";
import { chain, cross, dot, length, move, point, sub, turn, undo, type V3 } from "@/figur3d/mathe";
import type { Mood } from "@/lib/plan";

const MOODS: Mood[] = ["bereit", "arbeitet", "erinnert", "fertig", "schlaeft"];
const TRICKS = Object.keys(TRICK_MS) as Trick[];
const moment = (change: Partial<Moment>): Moment => ({ mood: "bereit", trick: null, since: 0, lasts: 1, time: 3.1, walk: 0, step: 0, facing: -1, gaze: { x: 0, y: 0 }, ...change });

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

  it("bleiben mit den Füssen auf dem Boden oder darüber", () => {
    for (const { name, pose } of poses) for (const ankle of [pose.lfy, pose.rfy]) expect(ankle, name).toBeGreaterThanOrEqual(13.3);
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

describe("Federn", () => {
  it("kommen zur Ruhe, wo sie hinsollen", () => {
    const springs = new Springs(), goal = { ...REST, y: 40, lx: -70, phones: 1 };
    for (let frame = 0; frame < 90; frame += 1) springs.step(goal, 1 / 60);
    for (const key of ["y", "lx", "phones"] as const) expect(springs.now[key]).toBeCloseTo(goal[key], 1);
  });

  it("drehen sich auf dem kürzesten Weg zurück", () => {
    const springs = new Springs();
    springs.jump({ ...REST, yaw: REST.yaw + Math.PI * 2, pitch: -Math.PI * 2 });
    springs.step(REST, 1 / 60);
    expect(Math.abs(springs.now.yaw - REST.yaw)).toBeLessThan(0.1);
    expect(Math.abs(springs.now.pitch)).toBeLessThan(0.1);
  });

  it("überstehen eine lange Pause", () => {
    const springs = new Springs();
    springs.step({ ...REST, y: 60 }, 30);
    expect(springs.now.y).toBeLessThan(80);
  });
});
