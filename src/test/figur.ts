import { TRICK_MS } from "@/components/nummern";
import { Motion } from "@/figur3d/bewegung";
import { STRIDE, type Mesh } from "@/figur3d/formen";
import { ankleOf, headFrame, type Look, type Moment } from "@/figur3d/haltung";
import { JOINTS } from "@/figur3d/koerper";
import { add, length, point, sub, type V3 } from "@/figur3d/mathe";
import { armOf, spineOf } from "@/figur3d/rumpf";

/** Womit die Tests der Figur ihn leben lassen und ihm dabei auf die Gelenke schauen. */

export const moment = (change: Partial<Moment>): Moment => ({ mood: "bereit", trick: null, since: 0, lasts: 1, time: 3.1, walk: 0, step: 0, pace: 0.5, facing: -1, gaze: { x: 0, y: 0 }, ...change });
export const corner = ({ data }: Mesh, index: number): V3 => [data[index * STRIDE], data[index * STRIDE + 1], data[index * STRIDE + 2]];

export type Wish = Omit<Moment, "walk" | "step" | "pace">;
export const wish = (change: Partial<Wish>): Wish => ({ mood: "bereit", trick: null, since: 0, lasts: 1, time: 0, facing: -1, gaze: { x: 0, y: 0 }, ...change });
/** Lässt ihn leben, sechzig Bilder je Sekunde, und schaut in jedem hin. `way` ist sein Weg je Sekunde. */
export function live(body: Motion, seconds: number, change: Partial<Wish>, see: (look: Look, at: number) => void = () => {}, way = 0) {
  for (let frame = 1; frame <= seconds * 60; frame += 1) {
    const at = frame / 60, lasts = change.trick ? TRICK_MS[change.trick] / 1000 : 1;
    see(body.update(wish({ ...change, trick: change.trick && at < lasts ? change.trick : null, since: at, lasts, time: (change.time ?? 0) + at }), 1 / 60, way / 60), at);
  }
}
/** Er steht ruhig da. Gerechnet wird das einmal, danach bekommt jeder seine eigene Abschrift. */
const stood = new Motion();
stood.settle(moment({ time: 0 }));
live(stood, 1, {});
export const standing = () => Object.assign(new Motion(), structuredClone({ ...stood }));

/** Wo jedes Gelenk im Raum ist. */
function places(look: Look): Record<string, V3> {
  const { pose } = look, spine = spineOf(pose), found: Record<string, V3> = { Becken: point(spine.hips, JOINTS.hip), Brust: point(spine.chest, [0, 75, 0]), Kopf: point(spine.chest, point(headFrame(pose), [0, 135, 0])) };
  for (const side of [-1, 1] as const) {
    const { sleeve, hand } = armOf(look, side, spine);
    Object.assign(found, { [`Ellbogen ${side}`]: sleeve[6], [`Handgelenk ${side}`]: sleeve[sleeve.length - 1], [`Finger ${side}`]: point(hand, [0, 18, 2]), [`Fuss ${side}`]: point(spine.whole, ankleOf(pose, side)) });
  }
  return found;
}
/** So stark darf sich die Geschwindigkeit von Bild zu Bild ändern, in Einheiten je Bild. Nur wer abspringt oder aufkommt, darf mehr. */
export const CALM: Record<string, number> = { Becken: 2.6, Brust: 2.8, Kopf: 2.8, Ellbogen: 4, Handgelenk: 5, Finger: 6.5, Fuss: 6 };
export const LEAPS: Record<string, number> = { Becken: 4, Brust: 4, Kopf: 4.5, Ellbogen: 4.5, Handgelenk: 6, Finger: 7.5, Fuss: 9 };
export const jolts = (name: string, limits: Record<string, number>) => {
  let before: Record<string, V3> | null = null, speed: Record<string, V3> | null = null, frame = 0;
  const wrong: string[] = [];
  // `at` ist, wo die Bühne ihn gerade hinträgt.
  const seen = (look: Look, at: V3) => {
    const now = Object.fromEntries(Object.entries(places(look)).map(([joint, place]) => [joint, add(place, at)])), past = before, was = speed;
    frame += 1;
    if (past) {
      speed = Object.fromEntries(Object.entries(now).map(([joint, at]) => [joint, sub(at, past[joint])]));
      if (was) for (const [joint, now] of Object.entries(speed)) { const jolt = length(sub(now, was[joint])); if (jolt > limits[joint.split(" ")[0]]) wrong.push(`${name}, ${(frame / 60).toFixed(2)} s, ${joint}: ${jolt.toFixed(1)}`); }
    }
    before = now;
  };
  return { wrong, see: (look: Look) => seen(look, [0, 0, 0]), seen };
};
