import { ball, join, loft, pill, ring, rgb, STRIDE, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import { paint } from "@/wohnung/farbe";
import { chance } from "@/wohnung/pinsel";

/**
 * Der Laden, in denselben Massen wie die Wohnung: ein Gang zwischen zwei
 * Regalen. Gebaut ist nur **ein** Stück davon, so lang wie von einem Halt zum
 * nächsten; es wird hintereinandergestellt, so weit man sieht. So darf die
 * Liste beliebig lang sein. Alles ist blaugrau, damit nur hervortritt, was
 * gesucht wird.
 */

/** Der Gang: halbe Breite, Abstand von Halt zu Halt, Höhe der Decke, wie weit die Aussenwände weg sind. */
export const AISLE = { half: 150, long: 440, high: 540, wall: 420 };
/** So hoch liegen die Bretter. Auf dem zweiten und dem vierten steht, was man sucht. */
export const BOARDS = [14, 88, 162, 236] as const;
/** Das Fenster am Ende: halbe Breite, unten, oben. Schmaler als der Gang, sonst sähe man dahinter die Regale weitergehen. */
const WINDOW = { half: 112, low: 84, high: 400 };

const RACK = tone("#7f9fc4", "#5d7ba3"), BACK = tone("#a9c0dc", "#86a1c4"), TRIM = tone("#3a4f78", "#293a5c"), WALL = tone("#e4ecf5", "#bccadd"), LID = tone("#d5e0ee", "#b3c4da"), INK = tone("#14131c", "#14131c", -1);
const PLAIN: readonly Tone[] = [tone("#c3d4e8", "#9cb3d0"), tone("#b4c8e0", "#8fa8c8"), tone("#d3e0ef", "#abbfd8")], TILES: readonly Tone[] = [tone("#eef3f9", "#dde6f1", -1), tone("#e6edf6", "#d4dfec", -1), tone("#e1e9f4", "#cfdbea", -1)];
const LAMP: Tone = { base: rgb("#fffdf2"), dark: rgb("#fffdf2"), gloss: -2 };
/** Von weitem ohne Kontur: Dort wären die Striche dichter als die Sachen und würden flimmern. */
const quiet = (one: Tone): Tone => ({ ...one, gloss: -1 });

type Shape = Parameters<typeof paint>[0];
type Face = "l" | "r" | "b" | "t" | "back" | "front";
/** Ein Kasten mit geraden Kanten; gebaut werden nur die Seiten, die man sieht. */
function box(l: number, r: number, b: number, t: number, back: number, front: number, sides: readonly Face[] = ["l", "r", "b", "t", "back", "front"]): Shape {
  const points: V3[] = [[l, b, front], [r, b, front], [r, t, front], [l, t, front], [l, b, back], [r, b, back], [r, t, back], [l, t, back]];
  const faces: Record<Face, [number, number, number][]> = { front: [[0, 1, 2], [0, 2, 3]], back: [[5, 4, 7], [5, 7, 6]], l: [[4, 0, 3], [4, 3, 7]], r: [[1, 5, 6], [1, 6, 2]], t: [[3, 2, 6], [3, 6, 7]], b: [[4, 5, 1], [4, 1, 0]] };
  return { points, faces: sides.flatMap((side) => faces[side]) };
}
const turned = (x: number, y: number, z: number, rows: readonly (readonly [number, number])[], count: number): Shape => loft(rows.map(([up, r]) => ring(count, [r, r], 2, (a, b): V3 => [x + a, y + up, z - b])), { start: false });
/** Ein flaches Band auf einer Fläche, als Tuschestrich: viel billiger als eine Röhre. `over` ist die Richtung, in die es breit ist. */
function band(from: V3, to: V3, over: V3, wide: number, color = INK): Mesh {
  const [a, b] = [from, to], h = wide / 2, p = (at: V3, k: number): V3 => [at[0] + over[0] * k, at[1] + over[1] * k, at[2] + over[2] * k];
  const points = [p(a, -h), p(b, -h), p(b, h * 0.7), p(a, h)];
  return paint({ points, faces: [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]] }, color);
}
const inWorld = (meshes: readonly Mesh[]): Mesh => { const mesh = join(...meshes); for (let at = 0; at < mesh.data.length; at += STRIDE) for (let n = 0; n < 3; n += 1) mesh.data[at + n] /= 100; return mesh; };

/** Was im Regal steht: immer ein paar Gleiche nebeneinander, Kartons mit Feld, Dosen, Flaschen. */
function stocked(side: -1 | 1, far: boolean): Mesh[] {
  const out: Mesh[] = [], front = side * AISLE.half, inner: Face = side < 0 ? "r" : "l", tint = (n: number) => (far ? quiet(PLAIN[n % 3]) : PLAIN[n % 3]);
  for (const [b, y] of BOARDS.entries()) {
    for (let z = -8, n = 0; z > -AISLE.long + 24; n += 1) {
      const r = chance(n * 3.7 + b * 9.1 + side * 2.3), kind = Math.floor(chance(n * 5.9 + b * 4.3 + side) * 3), color = Math.floor(r * 3), count = kind ? 3 + Math.floor(chance(n * 2.3 + b) * 3) : 1 + Math.floor(chance(n * 2.3 + b) * 2), w = kind === 0 ? 58 + 14 * r : kind === 1 ? 29 : 26;
      for (let k = 0; k < count && z - w > -AISLE.long + 6; k += 1, z -= w + 3) {
        const c = z - w / 2, x = front + side * 17, [l, e] = side < 0 ? [front - 34, front - 6] : [front + 6, front + 34];
        if (kind === 0) {
          const h = 40 + 14 * chance(n * 1.3); out.push(paint(box(l, e, y, y + h, c - w / 2, c + w / 2, [inner, "front", "t"]), tint(color)));
          if (!far) out.push(paint(box(side < 0 ? e : l - 1, side < 0 ? e + 1 : l, y + h * 0.3, y + h * 0.72, c - w * 0.32, c + w * 0.32, [inner, "front", "t"]), tint(color + 1)));
        } else if (kind === 1) { if (far) out.push(paint(box(l, e, y, y + 50, c - w / 2, c + w / 2, [inner, "front", "t"]), tint(color))); else for (const up of [0, 25]) out.push(paint(turned(x, y + up, c, [[0, 13], [24, 13]], 9), tint(color))); }
        else out.push(paint(turned(x, y, c, [[0, 11], [30, 11], [40, 4], [52, 4]], far ? 6 : 9), tint(color)));
      }
      z -= 9;
    }
  }
  return out;
}
/** Ein Stück Regal, links und rechts, von z = 0 nach hinten. `far` ist dasselbe für weit weg. */
export function rackPart(far: boolean): Mesh {
  const out: Mesh[] = [], { half, long } = AISLE, rack = far ? quiet(RACK) : RACK;
  for (const side of [-1, 1] as const) {
    const front = side * half, [l, r] = side < 0 ? [front - 68, front] : [front, front + 68], inner: Face = side < 0 ? "r" : "l";
    out.push(...stocked(side, far), paint(box(side < 0 ? l - 4 : r, side < 0 ? l : r + 4, 0, 318, -long, 0, [inner]), quiet(BACK)));
    for (const y of [...BOARDS, 310]) {
      out.push(paint(box(l, r, y - 8, y, -long, 0, [inner, "t", "b"]), quiet(RACK)));
      // Die Kanten der Bretter sind gezogen: So reissen sie zwischen zwei Stücken nicht ab.
      for (const [at, wide] of [[y, far ? 1.4 : 2.1], [y - 8, far ? 1 : 1.5]] as const) out.push(band([front - side * 0.5, at, 0], [front - side * 0.5, at, -long], [0, 1, 0], wide));
    }
    for (const z of [0, -long / 2]) out.push(paint(box(l, r, 0, 318, z - 3, z + 3, [inner, "front", "back"]), rack));
  }
  return inWorld(out);
}
/** Boden, Decke, Aussenwände und Lampe zu einem Stück Gang. */
export function hallPart(): Mesh {
  const { long, high, wall } = AISLE, out: Mesh[] = [], size = long / 5, half = Math.ceil(wall / size);
  for (let i = -half; i < half; i += 1) for (let j = 0; j < 5; j += 1) { const l = i * size, z = -j * size; out.push(paint({ points: [[l, 0, z], [l + size, 0, z], [l + size, 0, z - size], [l, 0, z - size]], faces: [[0, 1, 2], [0, 2, 3]] }, TILES[Math.floor(chance(i * 12.9 + j * 7.3) * 3)])); }
  // Die Fugen: auf den Boden gemalt, in der Mitte des Gangs kräftiger.
  for (let i = -half; i <= half; i += 1) out.push(band([i * size, 0.5, 0], [i * size, 0.5, -long], [1, 0, 0], 1.2 + 0.7 * chance(i * 3.1), SEAM));
  for (let j = 0; j < 5; j += 1) out.push(band([-wall, 0.5, -j * size], [wall, 0.5, -j * size], [0, 0, 1], 1.5 + 0.9 * chance(j * 5.7), SEAM));
  out.push(paint({ points: [[-wall, high, 0], [wall, high, 0], [wall, high, -long], [-wall, high, -long]], faces: [[0, 2, 1], [0, 3, 2]] }, quiet(LID)));
  for (const side of [-1, 1] as const) out.push(paint({ points: [[side * wall, 0, 0], [side * wall, high, 0], [side * wall, high, -long], [side * wall, 0, -long]], faces: side < 0 ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]] }, quiet(WALL)));
  out.push(paint(box(-112, 112, high - 9, high - 1, -long / 2 - 14, -long / 2 + 14, ["l", "r", "b", "front"]), LAMP));
  return inWorld(out);
}
const SEAM = tone("#8d9ab3", "#8d9ab3", -1);
/** Das Ende: eine Wand mit einem Fenster auf den Dom. Sie steht bei z = 0. */
export function endWall(): Mesh {
  const { wall, high } = AISLE, { half, low, high: top } = WINDOW, flat = quiet(WALL), out: Mesh[] = [];
  for (const [l, r, b, t] of [[-wall, -half, 0, high], [half, wall, 0, high], [-half, half, 0, low], [-half, half, top, high]] as const) out.push(paint(box(l, r, b, t, -6, 0, ["front"]), flat));
  for (const x of [-half, 0, half]) out.push(paint(box(x - 4, x + 4, low, top, -6, 7), TRIM));
  out.push(paint(box(-half - 8, half + 8, top - 4, top + 5, -6, 8), TRIM), paint(box(-half - 14, half + 14, low - 8, low, -6, 16), TRIM));
  return inWorld(out);
}
/** Die Kasse: ein Band, dahinter der Kasten mit dem Bildschirm. Vorn ist z = 0. */
export function till(): Mesh {
  const body = tone("#5d7ba3", "#46618a"), belt = tone("#2b3044", "#1b1f2f"), green = tone("#63d69a", "#3fae76"), out: Mesh[] = [];
  out.push(paint(box(64, 142, 0, 70, -330, 0), body), paint(box(60, 146, 70, 77, -334, 4), tone("#dfe8f2", "#b9c8da")), paint(box(74, 132, 77, 79, -220, -12), belt));
  for (let n = 1; n < 6; n += 1) out.push(band([75, 79.4, -12 - n * 34], [131, 79.4, -12 - n * 34], [0, 0, 1], 1.6, tone("#4b5170", "#4b5170", -1)));
  out.push(paint(box(64, 142, 18, 30, 0, 1.5, ["front", "l", "r", "t", "b"]), green), paint(pill([116, 77, -268], [116, 128, -268], 3, 3, 9), TRIM), paint(box(84, 138, 112, 150, -262, -254), belt), paint(box(89, 133, 117, 145, -254, -253, ["front"]), { base: rgb("#bfe3f7"), dark: rgb("#bfe3f7"), gloss: -2 }));
  return inWorld(out);
}
/** Ein Brett, das an jedem Halt herausfährt: Darauf steht, was man sucht, gross vor uns. Vorn ist z = 0, die Mitte bei x = 0. */
export function tray(): Mesh { return inWorld([paint(box(-46, 46, -7, 0, -42, 4), RACK), band([-46, 0.3, 4.2], [46, 0.3, 4.2], [0, 1, 0], 2)]); }

/** Der Einkaufswagen: Griff bei z = 0, der Korb liegt davor, also in -z. */
export const CART = { low: 42, high: 74, back: -18, front: -104, grip: 78 };
export function cart(): Mesh {
  const wire = tone("#e9eef2", "#9fb0bd"), grip = tone("#2f7f74", "#1d5750"), wheel = tone("#2b2a3d", "#171624"), out: Mesh[] = [], { low, high, back, front, grip: bar } = CART, wb = 33, wf = 29, tf = 33;
  const line = (r: number, ...p: V3[]) => out.push(paint(tube(p, p.map(() => r), 6), wire));
  out.push(paint(pill([-36, bar, 0], [36, bar, 0], 3.4, 3.4, 10), grip)); for (const s of [-1, 1]) line(2.2, [s * 34, bar, 0], [s * 34, 72, -8], [s * 36, high, back]);
  line(2.3, [-36, high, back], [36, high, back], [tf, high + 2, front], [-tf, high + 2, front], [-36, high, back]);
  line(2, [-wb, low, back], [wb, low, back], [wf, low + 4, front + 8], [-wf, low + 4, front + 8], [-wb, low, back]);
  for (let n = 0; n <= 6; n += 1) { const x = -1 + n / 3; line(1.1, [36 * x, high, back], [wb * x, low, back]); line(1.1, [tf * x, high + 2, front], [wf * x, low + 4, front + 8]); line(1, [wb * x, low, back], [wf * x, low + 4, front + 8]); }
  for (const s of [-1, 1]) for (let n = 1; n < 7; n += 1) { const t = n / 7; line(1.1, [s * (36 + (tf - 36) * t), high + 2 * t, back + (front - back) * t], [s * (wb + (wf - wb) * t), low + 4 * t, back + (front + 8 - back) * t]); }
  for (const [h, k] of [[53, 0.33], [64, 0.68]] as const) for (const s of [-1, 1]) line(1, [s * (wb + (36 - wb) * k), h, back], [s * (wf + (tf - wf) * k), h + 3, front + 8 * (1 - k)]);
  for (const s of [-1, 1]) { line(2, [s * 31, low, back], [s * 31, 16, back + 2], [s * 29, 13, front + 6]); for (const z of [back + 2, front + 8]) out.push(paint(ball([s * 30, 6.5, z], [3.4, 6.5, 6.5], 12, 8), wheel)); }
  return inWorld(out);
}
/** Die Teile unter ihrem Namen, so wie die Zeichnung sie braucht. */
export const buildShop = (): Record<string, Mesh> => ({ regal: rackPart(false), fern: rackPart(true), halle: hallPart(), ende: endWall(), kasse: till(), brett: tray(), wagen: cart() });
