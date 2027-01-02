import type { V3 } from "@/figur3d/mathe";
import { between, type Frame } from "@/wohnung/kamera";
import { fromRoom } from "@/wohnung/lageplan";
import { SCREEN_BIG } from "@/wohnung/moebel-projekte";
import { lensOf, type Camera } from "@/wohnung/welt";

/**
 * Wo wir im Projektzimmer stehen: schräg hinter Damon, so dass man über seine
 * Schulter auf den grossen Schirm schaut. Geht der Schirm auf, fahren wir davor,
 * bis er das ganze Bild füllt. Alles hier ist rein.
 */
type Seat = { /** Vom Ursprung des Zimmers aus, in Metern. */ eye: V3; yaw: number; pitch: number; /** Halber Blickwinkel als Steigung, nach oben und zur Seite. */ tall: number; side: number; /** Vor dem Schirm: so weit neben seiner Mitte, damit wir nicht durch Damons Kopf fahren, und so weit mindestens davor. */ aside: number; least: number };
const WIDE: Seat = { eye: [-0.88, 2.62, 4.62], yaw: 0.05, pitch: -0.185, tall: Math.tan(0.3), side: Math.tan(0.3) * (16 / 9), aside: 0, least: 0 };
const TALL: Seat = { eye: [-0.52, 2.46, 4.8], yaw: 0, pitch: -0.2, tall: Math.tan(0.5), side: 0.2524, aside: -0.55, least: 1 };

export function workRoom({ wide, aspect }: Frame, lean = 0): Camera {
  const { eye: [x, y, z], yaw, pitch, tall, side } = wide ? WIDE : TALL, off = 0.06 * lean;
  // Das Bild füllt den Schirm immer ganz. Ist er schmaler als gedacht, sehen wir dafür weiter: Die Seiten sollen nicht fehlen.
  return { eye: fromRoom("projekte", [x + off, y, z]), yaw: yaw - off / 7, pitch, fov: 2 * Math.atan(wide && aspect >= side / tall ? side / aspect : Math.max(tall, side / aspect)) };
}
/** Dicht vor dem grossen Schirm, gerade davor: Sein Bild reicht über alle vier Ränder hinaus. */
export function workScreen(frame: Frame): Camera {
  const { fov } = workRoom(frame), { aside, least } = frame.wide ? WIDE : TALL, { at: [x, y, z], yaw, wide, high } = SCREEN_BIG, tan = Math.tan(fov / 2), [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const away = Math.max(least, Math.min(high / 200 / tan, (wide / 200 - Math.abs(aside)) / (tan * frame.aspect)) * 0.97);
  return { eye: fromRoom("projekte", [x / 100 + aside * c + away * s, (y + high / 2) / 100, z / 100 - aside * s + away * c]), yaw: -yaw, pitch: 0, fov };
}
/** `into`: 0 im Zimmer, 1 vor dem Schirm. */
export const workSeat = (frame: Frame, into: number, lean = 0): Camera => between(workRoom(frame, lean * (1 - into)), workScreen(frame), into);

/** Wo ein Punkt des Zimmers (in Einheiten der Möbel) dann auf dem Bild liegt: 0 bis 1 von links und von oben. */
export function seenAt(frame: Frame, into: number, [a, b, d]: V3): { x: number; y: number; far: number } {
  const { view } = lensOf(workSeat(frame, into), frame.aspect), [x, y, z] = fromRoom("projekte", [a / 100, b / 100, d / 100]), to = (row: number) => view[row] * x + view[4 + row] * y + view[8 + row] * z + view[12 + row], far = to(3);
  return { x: 0.5 + to(0) / far / 2, y: 0.5 - to(1) / far / 2, far };
}
