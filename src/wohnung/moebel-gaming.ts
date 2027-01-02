import { ball, join, pill, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import { block, hull, lit, many, ROOM, rug, type Shape } from "@/wohnung/bauen";
import { band, beanbag, cabinet, cables, cLeg, cornerLine, cornerTop, flat, keyboard, monitorArm, plank, racer, stack, strip, television, tower, type Box } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";
import { GROUPS, inGroup } from "@/wohnung/lageplan";
import { shelf } from "@/wohnung/moebel-hobby";
import type { RoomName } from "@/wohnung/vertrag";

/**
 * Der Hobbyraum: ein schwarzer Tisch über Eck mit einer Bucht um ihn herum und Licht unter der Kante, darüber und daneben das
 * Regal mit allem, was man gern tut (`moebel-hobby.ts`), rechts Sitzsack und Fernseher, vorn die Matte. Am Rechner sitzt er in der Ecke, mit dem Gesicht zum
 * Schirm; weil er rechts davon sitzt und schräg schaut, sehen wir den Schirm an ihm vorbei.
 */
/** Der Schirm am Rechner: Mitte unten, Breite, Höhe, Wölbung. */
export const SCREEN = { x: -258, y: 84, z: -451, wide: 194, high: 92, bend: -15 };
/** Wo er am Rechner sitzt und wohin er schaut, und wo sein Stuhl steht. */
export const PC_PLACE: V3 = [-172, 40, -350], PC_YAW = -2.473, PC_CHAIR: V3 = [-164.5, 0, -340.5];
/** Der Fernseher auf seiner Bank: Mitte am Boden, Drehung, das Bild darauf (Breite, Höhe, Unterkante). Davor der Sitzsack, mit dem Gesicht zum Bild. */
export const TV = { at: inGroup("konsole", [338, 0, -322]), yaw: GROUPS.konsole.yaw - 1, wide: 116, high: 65, low: 38 };
/** Der Sitzsack steht ein Stück seitlich und weiter hinten: So sieht man auch von oben am Kopf vorbei auf das Bild. */
export const BEANBAG: V3 = inGroup("konsole", [132, 0, -240]), BEANBAG_YAW = GROUPS.konsole.yaw + 1.95;
/** Die Matte zum Trainieren: ihre Mitte. */
export const MAT: V3 = inGroup("sport", [208, 0, -112]);
/** Mitte unten des Fernsehbilds, knapp vor dem Glas. */
export const TV_PICTURE: V3 = [TV.at[0] - 0.4 * Math.sin(TV.yaw), TV.low, TV.at[2] - 0.4 * Math.cos(TV.yaw)];
/** Was er beim Spielen vor sich hat, je Platz: die Mitte des Schirms, die Oberseite von W A S D und wo die Maus liegt. Ohne Tasten und Maus spielt er mit dem Controller. */
export type Game = { room: RoomName; screen: V3; keys?: V3; mouse?: V3; /** Was man dort spielt: mit Maus und Tastatur, oder mit dem Controller. */ only: "maus" | "pad" };
export const PLAY: Readonly<Record<string, Game | undefined>> = {
  platz: { room: "gaming", screen: [SCREEN.x, SCREEN.y + SCREEN.high / 2, SCREEN.z + 5], keys: [-215, 66, -362.5], mouse: [-174.8, 61.5, -393.9], only: "maus" },
  sack: { room: "gaming", screen: [TV_PICTURE[0], TV.low + TV.high / 2, TV_PICTURE[2]], only: "pad" },
  /** Derselbe Platz am Spieltag: Da schaut er nur zu. */
  anpfiff: { room: "gaming", screen: [TV_PICTURE[0], TV.low + TV.high / 2, TV_PICTURE[2]], only: "pad" },
};
const CYAN = lit("#4fe6ff"), PINK = lit("#ff5fc0");
const COAL = tone("#3b3f58", "#262940"), DARK = tone("#232536", "#171825"), GREY = tone("#7d86a8", "#596184"), TEAL = tone("#57d9ef", "#2f9fb9"), ROSE = tone("#ff8fd0", "#c95b9f"), BLACK = tone("#101019", "#0b0b12");
const BACK = ROOM.back + 8;

/** Der gebogene Rahmen des breiten Bildschirms. */
function patchScreen(x: number, y: number, z: number, w: number, h: number, curve: number, thick: number): Shape {
  const cols = 14, at = (u: number, v: number, off: number): V3 => [x + u * (w / 2 + 4), y - 4 + v * (h + 8), z + curve * u * u + off];
  const rows = [[0, 0], [1, 0], [1, thick * 2], [0, thick * 2]] as const, points: V3[] = [], faces: [number, number, number][] = [];
  for (let c = 0; c <= cols; c += 1) for (const [v, off] of rows) points.push(at((c / cols) * 2 - 1, v, off));
  for (let c = 0; c < cols; c += 1) for (let k = 0; k < 4; k += 1) { const a = c * 4 + k, b = c * 4 + ((k + 1) % 4), d = a + 4, e = b + 4; faces.push([a, e, b], [a, d, e]); }
  faces.push([0, 1, 2], [0, 2, 3]); const l = cols * 4; faces.push([l, l + 2, l + 1], [l, l + 3, l + 2]);
  return { points, faces };
}
/** Die Maus: Spielt er, geht sie mit seiner Hand. Vorn ist +z. */
export const mouse = (): Mesh => join(paint(ball([0, 2.4, 0], [6.3, 4.3, 9.6], 16, 9), GREY), paint(pill([0, 6.2, 4], [0, 5.4, 6.6], 1.1, 1.1, 7), DARK));
/** Zwei Hörner und ein Mittelteil: ein Controller, der irgendwo liegt. */
const pad = ({ l, r, b, back, front }: Box): Mesh[] => { const [x, y, z] = [(l + r) / 2, b, (back + front) / 2]; return [paint(block(x, y, z, 24, 5, 12, 2, 5), TEAL), ...[-1, 1].map((s) => paint(tube([[x + s * 9, y + 3, z + 2], [x + s * 13, y + 2, z + 8]], [4, 3], 8), TEAL))]; };

/** Der Tisch über Eck: rechts auf einem C-Bein, links auf einem Schubladenkorpus. */
function desk(): Mesh[] {
  const [left, right, rear, wing, front, top] = [-382, -84, -476, -288, -236, 60], line = cornerLine(right, wing, front, 24), lamp = line.near.filter((_, n) => n > 0).map(([x, z]): V3 => [x - 0.6, top - 7.2, z - 1.6]);
  const steps = many(15, (n) => n / 14), mat = (edge: number, near: number, far: number, b: number, t: number, color: Tone) => paint(band(steps.map((t) => line.bend(edge + t * (1 - 2 * edge), near)), steps.map((t) => line.bend(edge + t * (1 - 2 * edge), far)), b, t), color);
  return [
    ...cornerTop(line, top - 5.5, top, COAL), paint(tube(lamp, lamp.map(() => 1.2), 6), PINK),
    // Ein Mauspad, das der Tischkante folgt, darauf die Tastatur, zu ihm gedreht. Die Maus liegt rechts davon (`PLAY`) und gehört nicht zum Tisch.
    mat(0.03, 3.4, 52, top, top + 1, tone("#8a7be0", "#6454b6")), mat(0.038, 4.6, 50.8, top + 0.9, top + 1.5, flat(tone("#3a2f78", "#2a215c"))), ...keyboard(-207, top + 1.5, -368.5, 56, DARK, [GREY, tone("#ff5fc0", "#c93b95"), TEAL], 0.668),
    plank(left + 4, wing - 4, 0, 6, -352, front - 12, DARK), ...cabinet({ l: left + 2, r: wing - 2, b: 6, t: top - 5.5, back: -360, front: front - 3 }, COAL, stack(left + 4.4, wing - 4.4, 8.4, top - 8, [1, 1, 1.4], (n) => ({ grip: "leiste" as const, ...(n === 1 ? { open: 24, inside: pad } : {}) })), { joint: BLACK, metal: TEAL }),
    ...cLeg(right - 12, rear + 2, -392, top - 5.5, COAL, 9), ...cables(-350, -150, top - 5.5, rear, -160, DARK),
    // Der breite Schirm an seinem Arm (das Bild kommt später davor) und der Rechner
    paint(patchScreen(SCREEN.x, SCREEN.y, SCREEN.z - 1, SCREEN.wide, SCREEN.high, 15, -4), DARK), ...monitorArm([-150, top, rear + 8], 138, [-190, 138, rear + 2], [SCREEN.x, 132, SCREEN.z - 15], GREY), ...tower({ l: -142, r: right - 2, b: top, t: top + 76, back: rear + 6, front: rear + 50 }, DARK, tone("#2d2a52", "#1e1b3b"), [CYAN, PINK]),
    ...racer(PC_CHAIR, PC_YAW, 37, COAL, TEAL, DARK),
  ];
}
export function gaming(): Mesh[] {
  const rim = tone("#5a4fa0", "#42397c");
  return [
    // An der Wand: ein Lichtband, und als Leuchtschrift sein Blick, > und der Cursor
    ...hull("hangs", [
      strip([-390, 464, BACK + 3], [110, 464, BACK + 3], "#4fe6ff", 2.6), paint(tube([[-46, 434, BACK + 6], [-16, 410, BACK + 6], [-46, 386, BACK + 6]], [3.4, 3.4, 3.4], 9), CYAN), paint(tube([[4, 434, BACK + 6], [26, 434, BACK + 6], [26, 386, BACK + 6], [4, 386, BACK + 6], [4, 434, BACK + 6]], [3.2, 3.2, 3.2, 3.2, 3.2], 9), PINK),
    ]),
    ...desk(), ...shelf(),
    ...rug(-136, -288, 150, 100, 5, tone("#2f2763", "#211b4a"), rim), paint(block(MAT[0], 0.4, MAT[2], 190, 3, 84, 1, 9), GREY),
    ...beanbag(BEANBAG, BEANBAG_YAW, ROSE), ...television(TV.at, TV.yaw, DARK, COAL, COAL, BLACK, DARK),
  ];
}
