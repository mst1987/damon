import type { V3 } from "@/figur3d/mathe";
import { ROOM } from "@/wohnung/bauen";
import type { Frame } from "@/wohnung/kamera";
import { fromRoom } from "@/wohnung/lageplan";
import { POST, SHELF_SIGNS } from "@/wohnung/moebel-post";
import { lensOf, type Camera } from "@/wohnung/welt";

/**
 * Der Platz am Posttisch. Von hier sehen wir Damon an der Fächerwand und die
 * Namen der Fächer über ihm, unten ist Platz für die Briefe. Liegt einer offen,
 * rückt am Telefon das Bild nach oben, damit das Blatt Platz hat. Am PC liegt das
 * Blatt rechts: Damon rückt nach links, und über ihm ist Platz für das, was er fragt. Ist
 * alles erledigt, schauen wir nach links zur Pflanze. Alles hier ist rein.
 */
type Seat = {
  /** Zur Seite von der Mitte, hoch, vor der Rückwand, in Metern. */ eye: V3; /** Dorthin zur Seite, wenn er giesst. */ plant: number; yaw: number; pitch: number;
  /** Über einem offenen Brief: so weit zur Seite, und so viel tiefer der Blick. */ open: readonly [number, number]; /** Halber Blickwinkel als Steigung, nach oben und zur Seite. */ tall: number; side: number;
};
const WIDE: Seat = { eye: [0.75, 1.8, 7.1], plant: -2.1, yaw: -0.03, pitch: -0.06, open: [1.3, -0.07], tall: 0.4, side: 0.64 };
const TALL: Seat = { eye: [0.72, 1.9, 6.4], plant: -2.82, yaw: 0, pitch: -0.13, open: [0, 0.28], tall: 0.547, side: 0.2528 };

/** `plant`: 0 er sortiert, 1 er giesst. `open`: 0 der Ständer, 1 ein offener Brief. Dazwischen wird weich gefahren. */
export type SeatState = { plant: number; open: number };
export function seatOf({ wide, aspect }: Frame, state: SeatState, lean = 0): Camera {
  const { eye, plant, yaw, pitch, open, tall, side } = wide ? WIDE : TALL;
  // Das Bild füllt den Schirm immer ganz. Ist er schmaler als gedacht, fehlt am PC rechts etwas und links nichts: Links steht Damon.
  const flat = wide ? (aspect >= side / tall ? side / aspect : tall) : Math.max(tall, side / aspect), cut = wide ? Math.atan(side) - Math.atan(flat * aspect) : 0;
  const at = fromRoom("post", [eye[0] + state.plant * plant + state.open * open[0] + 0.05 * lean, eye[1], eye[2] + ROOM.back / 100]);
  return { eye: at, yaw: yaw - cut - (0.05 * lean) / eye[2], pitch: pitch - open[1] * state.open, fov: 2 * Math.atan(flat) };
}

/** Wo ein Punkt des Zimmers (in Metern) von dort aus auf dem Bild liegt: 0 bis 1 von links und von oben. */
export function seenFrom(frame: Frame, state: SeatState, at: V3): { x: number; y: number } {
  const { view } = lensOf(seatOf(frame, state), frame.aspect), [x, y, z] = fromRoom("post", at), to = (row: number) => view[row] * x + view[4 + row] * y + view[8 + row] * z + view[12 + row], far = to(3);
  return { x: 0.5 + to(0) / far / 2, y: 0.5 - to(1) / far / 2 };
}
/** Wo Platz für seine Blase ist: So weit links steht sein Kopf, und bis hierhin darf sie herunter, ohne die Namen der Fächer oder ihn zu verdecken. */
export function roomToTalk(frame: Frame, state: SeatState): { x: number; y: number } {
  const [x, y, z] = POST.spots[state.plant > 0.5 ? "pflanze" : "platz"]!.at, head = seenFrom(frame, state, [x, y + 2, z]), { at: [l, high, d], high: h } = SHELF_SIGNS[0];
  return { x: head.x, y: state.plant > 0.5 ? head.y : Math.min(head.y, seenFrom(frame, state, [l / 100, (high + h) / 100, d / 100]).y) };
}
