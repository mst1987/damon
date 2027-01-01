import { chain, clamp, ease, stretch, type M4, type V3 } from "@/figur3d/mathe";
import { roomX, type Frame } from "@/wohnung/kamera";
import { ROOM } from "@/wohnung/moebel";
import { lensOf, type Camera } from "@/wohnung/welt";

/**
 * Der dritte Platz: von schräg oben, wie auf ein Puppenhaus. Wir stehen links
 * vorn über der Wohnung, weit weg und mit langer Brennweite, damit nichts
 * stürzt. Die Decke sehen wir von oben nicht, und die Trennwände, die uns im
 * Weg stehen, fahren herunter. Alles hier ist rein.
 */
export const ABOVE = { yaw: 0.6, pitch: -0.66, fov: 0.34, /** So weit reicht der Boden nach vorn. */ edge: 1.3, /** So viel bleibt von einer Wand stehen, die im Weg ist. */ low: 0.075 };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type Overlook = { /** Wie in `View`. */ place: number; near: number; him: V3; /** 0 ein Zimmer, 1 die ganze Wohnung. */ whole: number; x: number; y: number };
export function aboveCamera({ place, near, him, whole, x, y }: Overlook, { wide, aspect }: Frame): Camera {
  const yaw = ABOVE.yaw + 0.03 * x, pitch = ABOVE.pitch - 0.012 * y, { fov } = ABOVE, tan = Math.tan(fov / 2), deep = ROOM.back / 100;
  // So viel muss ins Bild: ein Zimmer über Eck, die ganze Wohnung, oder er mit etwas Platz um sich.
  const needs = (across: number, upright: number) => Math.max(across / (2 * tan * aspect), upright / (2 * tan));
  const one = wide ? needs(9.6, 8.6) : needs(6.6, 8.6), all = needs(wide ? 33 : 17, 12), him2 = wide ? needs(5.6, 4.6) : needs(3.6, 5), far = mix(mix(one, all, whole), him2, near);
  // Das Zimmer bleibt in der Mitte, und wer darin herumläuft, zieht das Bild ein Stück mit.
  const middle: V3 = [mix(roomX(place), 4, whole), 1.1, deep * 0.5], share = mix(0.3 * (1 - whole), 1, near), at = middle.map((value, n) => mix(value, n === 1 ? him[1] + 1 : him[n], share)) as unknown as V3;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return { eye: [at[0] - sy * cp * far, at[1] - sp * far, at[2] + cy * cp * far], yaw, pitch, fov };
}

/** Wie hoch die fünf Trennwände stehen, von links nach rechts. Was links von uns steht, verdeckt das Zimmer und fährt herunter. */
export const wallsFrom = (place: number, whole: number, open: number): number[] => Array.from({ length: 5 }, (_, n) => mix(1, mix(ABOVE.low, 1, ease(clamp(n - place, 0, 1)) * (n === 4 ? 1 : 1 - whole)), ease(open)));

/** Was vor uns hängt, kommt mit: Es sitzt von `now` aus an derselben Stelle im Bild wie vorher von `front` aus. */
export function carried(front: Camera, now: Camera): M4 {
  const a = lensOf(front, 1), b = lensOf(now, 1), { eye } = front, dot = (v: V3) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
  const into = new Float32Array([a.right[0], a.up[0], -a.ahead[0], 0, a.right[1], a.up[1], -a.ahead[1], 0, a.right[2], a.up[2], -a.ahead[2], 0, -dot(a.right), -dot(a.up), dot(a.ahead), 1]);
  const back = new Float32Array([...b.right, 0, ...b.up, 0, -b.ahead[0], -b.ahead[1], -b.ahead[2], 0, ...now.eye, 1]);
  return chain(back, stretch(1, 1, b.f / a.f), into);
}
/** Der Blick durch einen Punkt im Bild, von -1 bis 1. */
export function rayOf(camera: Camera, aspect: number, a: number, b: number): { from: V3; way: V3 } {
  const { right, up, ahead, field } = lensOf(camera, aspect), way = [0, 1, 2].map((n) => right[n] * a * field[0] + up[n] * b * field[1] + ahead[n]), long = Math.hypot(...way);
  return { from: camera.eye, way: [way[0] / long, way[1] / long, way[2] / long] };
}
/** Trifft der Blick diese Schachtel? Dann wie weit weg. */
export function hitBox({ from, way }: { from: V3; way: V3 }, low: V3, high: V3): number | null {
  let first = 0, last = Infinity;
  for (let n = 0; n < 3; n += 1) { const a = (low[n] - from[n]) / (way[n] || 1e-9), b = (high[n] - from[n]) / (way[n] || 1e-9); first = Math.max(first, Math.min(a, b)); last = Math.min(last, Math.max(a, b)); }
  return first <= last ? first : null;
}
