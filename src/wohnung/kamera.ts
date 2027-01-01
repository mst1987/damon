import { clamp, ease, type V3 } from "@/figur3d/mathe";
import { ROOMS } from "@/wohnung/moebel";
import type { Camera } from "@/wohnung/welt";
import { ORDER } from "@/wohnung/zimmer";

/**
 * Wo wir stehen. Es gibt zwei Plätze: **im Raum** (das ganze Zimmer, mit den
 * Zetteln vor uns) und **bei Damon** (nah, und die Kamera geht mit ihm mit).
 * Dazu kommt der Blick auf eine Tafel, die man heranholt. Dazwischen wird immer
 * weich gefahren. Alles hier ist rein.
 */
export type Frame = { /** Breiter als hoch? */ wide: boolean; /** Breite durch Höhe. */ aspect: number };
/** So weit vom Zettel vorn bis zu uns; daran hängt, wie gross er aussieht. */
export const REACH = 2.72;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** So hoch steht unser Auge, und so weit vorn. */
export const EYE = { high: 2.1, wide: 9.5, tall: 12 };

/** Hochkant öffnet sich der Blick, damit das Zimmer hineinpasst. */
export const lensFor = ({ wide, aspect }: Frame) => (wide ? 0.7 : clamp(2 * Math.atan(0.266 / Math.min(aspect, 0.62)), 0.86, 1.14));

export type View = {
  /** 0 ist die Küche, 3 das Gaming-Zimmer, dazwischen sind wir unterwegs. */
  place: number; /** Wie schnell wir gehen; dann neigt sich der Blick mit. */ speed: number;
  /** 0 im Raum, 1 bei Damon. */ near: number; /** Wo er steht, und wie hoch sein Kopf ist. */ him: V3; head: number; /** So breit muss das Bild dort mindestens sein. */ span?: number;
  /** Kopf bewegen, von -1 bis 1. */ x: number; y: number; /** Beim Hereinkommen: 0 draussen, 1 da. */ entered: number;
};
/** Die Mitte zwischen den Zimmern. */
export function roomX(place: number): number { const i = clamp(Math.floor(place), 0, 2), t = clamp(place - i, -0.4, 1.4); return mix(ROOMS[ORDER[i]], ROOMS[ORDER[i + 1]], t) / 100; }

export function cameraOf({ place, speed, near, him, head, span = 1.5, x, y, entered }: View, frame: Frame): Camera {
  const { wide } = frame, fov = lensFor(frame), i = clamp(Math.floor(place), 0, 2), between = Math.sin(Math.PI * clamp(place - i, 0, 1)) ** 2, late = 1 - ease(entered);
  const z = (wide ? EYE.wide : EYE.tall) + 0.9 * between - 2.4 * late * late, lean = clamp(speed * 0.05, -0.16, 0.16);
  const far: Camera = { eye: [roomX(place) + 0.34 * x, EYE.high - 0.14 * y, z], yaw: (-0.34 * x) / (z - 0.3) + lean, pitch: (wide ? -0.07 : -0.15) - 0.006 * y + 0.05 * late, fov };
  if (near < 0.0005) return far;
  // Bei ihm: So nah, dass er gut die halbe Höhe füllt, und über dem Kopf bleibt Platz für die Blase.
  const tan = Math.tan(fov / 2), away = Math.max(head / (2 * tan * (wide ? 0.54 : 0.4)), span / (2 * tan * frame.aspect)), e = near;
  const close: Camera = { eye: [him[0] + 0.2 * x, him[1] + head * (wide ? 0.82 : 0.8) + 0.16 - 0.08 * y, him[2] + away], yaw: (-0.2 * x) / away + lean, pitch: -0.075 - 0.004 * y, fov };
  return { eye: [mix(far.eye[0], close.eye[0], e), mix(far.eye[1], close.eye[1], e), mix(far.eye[2], close.eye[2], e)], yaw: mix(far.yaw, close.yaw, e), pitch: mix(far.pitch, close.pitch, e), fov };
}

/** Dicht vor eine Tafel: so nah, dass sie das Bild füllt, und gerade davor. Ist sie breiter als das Bild, lässt sie sich um `slack` schieben. */
export function beforeBoard({ at, wide: w100, high: h100, x0, slides }: { at: V3; wide: number; high: number; x0: number; slides: boolean }, frame: Frame, pan: number, lean: { x: number; y: number }): { camera: Camera; slack: number } {
  const { wide, aspect } = frame, fov = lensFor(frame), tan = Math.tan(fov / 2), w = w100 / 100, h = h100 / 100;
  const away = Math.max(h / 2 / (tan * (slides && !wide ? 0.56 : 0.6)), slides && !wide ? 0 : ((w / 2) * 1.1) / (tan * aspect)), slack = Math.max(0, w / 2 - away * tan * aspect + 0.08);
  return { slack, camera: { eye: [(x0 + at[0]) / 100 + (slack > 0 ? clamp(pan, -slack, slack) : 0) + 0.03 * lean.x, at[1] / 100 + h / 2 - away * tan * (wide ? 0.02 : 0.03) - 0.02 * lean.y, at[2] / 100 + away], yaw: 0, pitch: 0, fov } };
}
export const between = (a: Camera, b: Camera, t: number): Camera => (t <= 0 ? a : { eye: [mix(a.eye[0], b.eye[0], t), mix(a.eye[1], b.eye[1], t), mix(a.eye[2], b.eye[2], t)], yaw: mix(a.yaw, b.yaw, t), pitch: mix(a.pitch, b.pitch, t), fov: mix(a.fov, b.fov, t) });

/** Wem die Kamera bei ihm folgt. Tritt er nur von einem Fuss auf den anderen, bleibt sie stehen; erst wenn er weiter weg ist, geht sie mit. */
const LOOSE = 0.28;
export const loose = (off: number) => Math.sign(off) * Math.max(0, Math.abs(off) - LOOSE);
export type Trail = { x: number; y: number; z: number; head: number; span: number };
/** Weich hinterher, und am Ende wirklich still: Jedes Zittern kostet ein ganzes Bild des Raums. */
export function trail(at: Trail, goal: Trail, share: number) { for (const key of ["x", "y", "z", "head", "span"] as const) { const open = goal[key] - at[key]; at[key] = Math.abs(open) < 0.0015 ? goal[key] : at[key] + open * share; } }

/** Zieht man zwei Finger auseinander, kommen wir näher. Ab der Mitte rastet der andere Platz ein. */
export const pinched = (from: number, ratio: number) => clamp(from + Math.log2(Math.max(0.05, ratio)) * 0.9, 0, 1);
export const settles = (near: number, from: number): 0 | 1 => (from < 0.5 ? (near > 0.28 ? 1 : 0) : near < 0.72 ? 0 : 1);
