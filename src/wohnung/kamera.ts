import { clamp, ease, type V3 } from "@/figur3d/mathe";
import { barOf, DEEP, HOUSE, middleOf, sameRow, type House, type Room } from "@/wohnung/lageplan";
import type { Camera } from "@/wohnung/welt";

/**
 * Wo wir stehen. Es gibt zwei Plätze: **im Raum** (das ganze Zimmer, mit den
 * Zetteln vor uns) und **bei Damon** (nah, und die Kamera geht mit ihm mit).
 * Dazu kommt der Blick auf eine Tafel, die man heranholt. Dazwischen wird immer
 * weich gefahren. Nur zwischen zwei Reihen des Hauses steht eine ganze Wand:
 * Da gehen wir zur Seite hinaus, und dahinter blendet das andere Zimmer ein.
 * Wo ein Zimmer steht, sagt der Hausplan. Alles hier ist rein.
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
  /** Das wievielte Zimmer der Leiste, dazwischen sind wir unterwegs. */
  place: number; /** Wie schnell wir gehen; dann neigt sich der Blick mit. */ speed: number;
  /** 0 im Raum, 1 bei Damon. */ near: number; /** Wo er steht, und wie hoch sein Kopf ist. */ him: V3; head: number; /** So breit muss das Bild dort mindestens sein. */ span?: number; /** So weit gehen wir um ihn herum (im Bogenmass, 0 ist gerade davor). */ round?: number;
  /** Kopf bewegen, von -1 bis 1. */ x: number; y: number; /** Beim Hereinkommen: 0 draussen, 1 da. */ entered: number;
  /** So weit stehen wir im Raum neben der Mitte. */ shift?: number;
};
/** Zwischen welchen zwei Zimmern der Leiste wir sind, und wie weit. */
export function passing(place: number, house: House = HOUSE): { from: Room; to: Room; t: number; /** Geht es einfach zur Seite, oder liegt eine ganze Wand dazwischen? */ slides: boolean } {
  const bar = barOf(house), i = clamp(Math.floor(place), 0, Math.max(0, bar.length - 2)), from = bar[i], to = bar[i + 1] ?? from; return { from, to, t: place - i, slides: sameRow(from, to) };
}
/** So weit gehen wir zur Seite, bevor das andere Zimmer einblendet. */
const ASIDE = 2.6;
/** Der Punkt, vor dem wir stehen: die Mitte des Zimmers, und wie weit hinten es anfängt. `cut`: 0 mitten im Zimmer, 1 an der Stelle, an der es wechselt. */
export type Anchor = { x: number; z: number; /** Das Zimmer, in das wir schauen. */ room: Room; cut: number };
const zero = ({ rect }: Room) => rect[2] + DEEP;
export function anchorAt(place: number, house: House = HOUSE): Anchor {
  const { from, to, t, slides } = passing(place, house), k = clamp(t, -0.4, 1.4), here = k < 0.5 ? from : to;
  if (slides || from === to) return { x: mix(middleOf(from), middleOf(to), k), z: mix(zero(from), zero(to), clamp(k, 0, 1)), room: here, cut: 0 };
  // Erst ein Stück auf das andere zu, dort wechselt das Bild, und drüben kommen wir von derselben Seite herein.
  const way = k < 0 ? k * 3 : k > 1 ? (k - 1) * 3 : k < 0.5 ? ASIDE * ease(k, 0, 0.9) : -ASIDE * ease(1 - k, 0, 0.9);
  return { x: middleOf(here) + way, z: zero(here), room: here, cut: k <= 0 || k >= 1 ? 0 : 1 - Math.abs(2 * k - 1) };
}

/** So weit können wir von ihm aus in diese Richtung zurückgehen, ohne in der Wand zu stehen. Nach vorn ist das Zimmer offen. */
function spaceFrom([x, , z]: V3, round: number, { rect: [x0, x1, z0] }: Room): number {
  const [s, c] = [Math.sin(round), Math.cos(round)], keep = 0.35; return Math.max(1, Math.min(s < -0.01 ? (x - x0 - keep) / -s : s > 0.01 ? (x1 - keep - x) / s : Infinity, c < -0.01 ? (z - z0 - keep) / -c : Infinity));
}
/** So weit müssen wir im Raum nach rechts, damit auch das noch ganz im Bild ist, was dort bis `edge` reicht: gerechnet von der Mitte des Zimmers, `z` von seiner hinteren Wand. */
export function shiftTo(edge: number, z: number, frame: Frame): number {
  const half = ((frame.wide ? EYE.wide : EYE.tall) - z) * Math.tan(lensFor(frame) / 2) * frame.aspect; return Math.max(0, edge - 0.93 * half);
}
export function cameraOf({ place, speed, near, him, head, span = 1.5, round = 0, x, y, entered, shift = 0 }: View, frame: Frame, house: House = HOUSE): Camera {
  const { wide } = frame, fov = lensFor(frame), { t, slides } = passing(place, house), at = anchorAt(place, house), between = slides ? Math.sin(Math.PI * clamp(t, 0, 1)) ** 2 : 0, late = 1 - ease(entered);
  const z = (wide ? EYE.wide : EYE.tall) + 0.9 * between - 2.4 * late * late, lean = clamp(speed * 0.05, -0.16, 0.16);
  const far: Camera = { eye: [at.x + shift + 0.34 * x, EYE.high - 0.14 * y, at.z + z], yaw: (-0.34 * x) / (z - 0.3) + lean, pitch: (wide ? -0.07 : -0.15) - 0.006 * y + 0.05 * late, fov };
  if (near < 0.0005) return far;
  // Bei ihm: So nah, dass er gut die halbe Höhe füllt, und über dem Kopf bleibt Platz für die Blase.
  // Steht dort schon die Wand, bleiben wir davor und sehen dafür weiter.
  const tan = Math.tan(fov / 2), wants = Math.max(head / (2 * tan * (wide ? 0.54 : 0.4)), span / (2 * tan * frame.aspect)), away = Math.min(wants, spaceFrom(him, round, at.room)), [s, c] = [Math.sin(round), Math.cos(round)], aside = 0.2 * x;
  const close: Camera = { eye: [him[0] + c * aside + s * away, him[1] + head * (wide ? 0.82 : 0.8) + 0.16 - 0.08 * y, him[2] - s * aside + c * away], yaw: -aside / away + lean - round, pitch: -0.075 - 0.004 * y, fov: away < wants ? Math.min(1.25, 2 * Math.atan((tan * wants) / away)) : fov };
  return { eye: [mix(far.eye[0], close.eye[0], near), mix(far.eye[1], close.eye[1], near), mix(far.eye[2], close.eye[2], near)], yaw: mix(far.yaw, close.yaw, near), pitch: mix(far.pitch, close.pitch, near), fov: mix(fov, close.fov, near) };
}

/** Dicht vor eine Tafel: so nah, dass sie das Bild füllt, und gerade davor. `at` ist die Mitte ihrer Unterkante in der Wohnung, `yaw` ist, wie ihre Wand gedreht ist. Ist sie breiter als das Bild, lässt sie sich um `slack` schieben. */
export function beforeBoard({ at, yaw = 0, wide: w100, high: h100, slides }: { at: V3; yaw?: number; wide: number; high: number; slides: boolean }, frame: Frame, pan: number, lean: { x: number; y: number }): { camera: Camera; slack: number } {
  const { wide, aspect } = frame, fov = lensFor(frame), tan = Math.tan(fov / 2), w = w100 / 100, h = h100 / 100;
  const away = Math.max(h / 2 / (tan * (slides && !wide ? 0.56 : 0.6)), slides && !wide ? 0 : ((w / 2) * 1.1) / (tan * aspect)), slack = Math.max(0, w / 2 - away * tan * aspect + 0.08);
  const aside = (slack > 0 ? clamp(pan, -slack, slack) : 0) + 0.03 * lean.x, [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  return { slack, camera: { eye: [at[0] + c * aside + s * away, at[1] + h / 2 - away * tan * (wide ? 0.02 : 0.03) - 0.02 * lean.y, at[2] - s * aside + c * away], yaw: -yaw, pitch: 0, fov } };
}
export const between = (a: Camera, b: Camera, t: number): Camera => (t <= 0 ? a : { eye: [mix(a.eye[0], b.eye[0], t), mix(a.eye[1], b.eye[1], t), mix(a.eye[2], b.eye[2], t)], yaw: mix(a.yaw, b.yaw, t), pitch: mix(a.pitch, b.pitch, t), fov: mix(a.fov, b.fov, t) });

/** Wem die Kamera bei ihm folgt. Tritt er nur von einem Fuss auf den anderen, bleibt sie stehen; erst wenn er weiter weg ist, geht sie mit. */
const LOOSE = 0.28;
export const loose = (off: number) => Math.sign(off) * Math.max(0, Math.abs(off) - LOOSE);
export type Trail = { x: number; y: number; z: number; head: number; span: number; round: number };
/** Weich hinterher, und am Ende wirklich still: Jedes Zittern kostet ein ganzes Bild des Raums. */
export function trail(at: Trail, goal: Trail, share: number) { for (const key of ["x", "y", "z", "head", "span", "round"] as const) { const open = goal[key] - at[key]; at[key] = Math.abs(open) < 0.0015 ? goal[key] : at[key] + open * share; } }

/** Zieht man zwei Finger auseinander, kommen wir näher. Ab der Mitte rastet der andere Platz ein. */
/** Von oben geht es weiter: -1 ist die ganze Wohnung, 0 das Zimmer, 1 bei ihm. `least` sagt, wie weit es gerade geht. */
export type Zoom = -1 | 0 | 1;
export const pinched = (from: number, ratio: number, least: Zoom = 0) => clamp(from + Math.log2(Math.max(0.05, ratio)) * 0.9, least, 1);
export const settles = (near: number, from: number): Zoom => { const start = Math.round(from), by = near - start; return clamp(Math.abs(by) > 0.28 ? start + Math.sign(by) * Math.max(1, Math.round(Math.abs(by))) : start, -1, 1) as Zoom; };
