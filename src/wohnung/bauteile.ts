import { ball, loft, pill, ring, STRIDE, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import { chain, move, turn, type V3 } from "@/figur3d/mathe";
import { paint } from "@/wohnung/farbe";
import { block, hull, INK, lathe, lit, many, placed, ROOM, slab, spun, stroke, type Shape } from "@/wohnung/bauen";

/**
 * Moderne Möbel aus echten Brettern: Ein Schrank ist ein Korpus (Seiten, Boden, Deckel, Rückwand), die Fronten
 * sitzen bündig darin, ringsum läuft eine Fuge. Was offen steht, ist ein Kasten mit Boden und Inhalt.
 * Alle Masse vom Zimmer aus, in Damons Einheiten.
 */
export type Box = { l: number; r: number; b: number; t: number; back: number; front: number };
/** Ohne Glanz: Flächen, die ruhig bleiben sollen. */
export const flat = (color: Tone): Tone => ({ ...color, gloss: -1 });
export const DEEP = tone("#211f2c", "#15141d"), STEEL = tone("#dfe7ec", "#a9b8c4"), BLACK = tone("#2a2b38", "#191a25"), BEECH = tone("#f0cf9f", "#cfa06a");
export const plank = (l: number, r: number, b: number, t: number, back: number, front: number, color: Tone): Mesh => paint(slab(l, r, b, t, back, front), color);
/** Ein Brett mit einem Tuschestrich auf der Vorderkante. */
export const board = (l: number, r: number, b: number, t: number, back: number, front: number, color: Tone, ink = 1.2): Mesh[] => [plank(l, r, b, t, back, front, color), stroke([[l + 0.6, t - 0.2, front + 0.1], [r - 0.6, t - 0.2, front + 0.1]], ink)];
/** Maserung: wenige feine Striche auf einer Holzfläche. */
export const grain = (l: number, r: number, y: number, back: number, front: number, count = 4): Mesh[] => many(count, (n) => { const z = back + ((n + 0.6) / count) * (front - back), a = l + (r - l) * (((n * 37) % 23) / 60), b = Math.min(r - 3, a + (r - l) * (0.35 + (((n * 53) % 19) / 60))); return stroke([[a + 3, y + 0.25, z], [(a + b) / 2, y + 0.25, z + 1.2], [b, y + 0.25, z]], 0.3); });

export type Front = { l: number; r: number; b: number; t: number; color?: Tone; /** So weit steht sie offen: eine Schublade mit Kasten. */ open?: number; /** Was darin liegt, auf dem Boden des Kastens. */ inside?: (box: Box) => Mesh[]; /** Griffmulde oben (die Front ist dort kürzer), eine Leiste, oder glatt. */ grip?: "mulde" | "leiste" | "glatt" };
export const GAP = 1.5, WALL = 2.4, CHANNEL = 4.6;
/**
 * Ein Schrank mit bündigen Fronten. `fronts` geben die Felder an, die Fuge zieht sich davon ab.
 * `joint` ist die Farbe in den Fugen und Griffmulden.
 */
export function cabinet({ l, r, b, t, back, front }: Box, body: Tone, fronts: readonly Front[], { joint = DEEP, metal = BLACK, lid = true, inner = BEECH }: { joint?: Tone; metal?: Tone; lid?: boolean; inner?: Tone } = {}): Mesh[] {
  const out: Mesh[] = [plank(l, l + WALL, b, t, back, front, body), plank(r - WALL, r, b, t, back, front, body), plank(l + WALL, r - WALL, b, b + WALL, back, front - 0.3, body), plank(l + WALL, r - WALL, b + WALL, t, back, back + 1.5, flat(joint))];
  if (lid) out.push(plank(l + WALL, r - WALL, t - WALL, t, back, front - 0.3, body));
  for (const one of fronts) {
    const color = one.color ?? body, { open = 0, grip = "mulde" } = one, [x0, x1, y0, y1] = [one.l + GAP / 2, one.r - GAP / 2, one.b + GAP / 2, one.t - GAP / 2 - (grip === "mulde" ? CHANNEL : 0)], z = front + open;
    if (open > 0) {
      // Die Öffnung im Korpus: fünf dunkle Wände.
      const deep = back + 3, f = front - 3; out.push(plank(one.l - 0.4, one.l + 0.3, one.b, one.t, deep, f, flat(joint)), plank(one.r - 0.3, one.r + 0.4, one.b, one.t, deep, f, flat(joint)), plank(one.l, one.r, one.b - 0.4, one.b + 0.3, deep, f, flat(joint)), plank(one.l, one.r, one.t - 0.3, one.t + 0.4, deep, f, flat(joint)));
      // Der Kasten: Boden, Seiten, Rückwand.
      const [a, e, low, high, rear] = [x0 + 2.2, x1 - 2.2, y0 + 1.6, y0 + (y1 - y0) * 0.8, back + 6 + open]; out.push(plank(a, e, low, low + 1.4, rear, z - 2.2, inner), plank(a, a + 1.7, low, high, rear, z - 2.2, inner), plank(e - 1.7, e, low, high, rear, z - 2.2, inner), plank(a, e, low, high, rear, rear + 1.7, inner));
      if (one.inside) out.push(...one.inside({ l: a + 2, r: e - 2, b: low + 1.4, t: high, back: Math.max(rear + 2, front - 6), front: z - 3 }));
    } else out.push(plank(one.l - 0.4, one.r + 0.4, one.b - 0.4, one.t + 0.4, front - 5.4, front - 3.4, flat(joint)));
    out.push(plank(x0, x1, y0, y1, z - 2.4, z, color));
    if (grip === "leiste") out.push(plank(x0 + (x1 - x0) * 0.2, x1 - (x1 - x0) * 0.2, y1 - 2.2, y1 + 0.4, z - 1, z + 2.6, metal));
  }
  return out;
}
/** Felder übereinander, von oben nach unten, nach ihren Anteilen. */
export const stack = (l: number, r: number, b: number, t: number, parts: readonly number[], more: Partial<Front> | ((n: number) => Partial<Front>) = {}): Front[] => { const sum = parts.reduce((a, c) => a + c, 0); let top = t; return parts.map((part, n) => { const high = ((t - b) * part) / sum, one: Front = { l, r, b: top - high, t: top, ...(typeof more === "function" ? more(n) : more) }; top -= high; return one; }); };

/** Arbeitsplatte mit einem ausgeschnittenen Becken: Man sieht hinein, auch von oben. */
export function worktop({ l, r, b, t, back, front }: Box, color: Tone, hole: readonly [l: number, r: number, back: number, front: number], basin: Tone = STEEL, deep = 17): Mesh[] {
  const edge = [stroke([[l + 1, t - 0.1, front + 0.1], [r - 1, t - 0.1, front + 0.1]], 1.3)];
  const [hl, hr, hb, hf] = hole, points: V3[] = [], faces: [number, number, number][] = [], face = (...c: V3[]) => { const n = points.push(...c) - 4; faces.push([n, n + 1, n + 2], [n, n + 2, n + 3]); };
  const xs = [l, hl, hr, r], zs = [front, hf, hb, back];
  for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) if (i !== 1 || j !== 1) { face([xs[i], t, zs[j]], [xs[i + 1], t, zs[j]], [xs[i + 1], t, zs[j + 1]], [xs[i], t, zs[j + 1]]); face([xs[i], b, zs[j + 1]], [xs[i + 1], b, zs[j + 1]], [xs[i + 1], b, zs[j]], [xs[i], b, zs[j]]); }
  face([l, b, front], [r, b, front], [r, t, front], [l, t, front]); face([r, b, front], [r, b, back], [r, t, back], [r, t, front]); face([l, b, back], [l, b, front], [l, t, front], [l, t, back]);
  const low = t - deep, bowl: V3[] = [], sides: [number, number, number][] = [], inward = (...c: V3[]) => { const n = bowl.push(...c) - 4; sides.push([n, n + 1, n + 2], [n, n + 2, n + 3]); };
  inward([hl, low, hf], [hr, low, hf], [hr, low, hb], [hl, low, hb]); inward([hl, low, hb], [hr, low, hb], [hr, t, hb], [hl, t, hb]); inward([hr, low, hf], [hl, low, hf], [hl, t, hf], [hr, t, hf]); inward([hl, low, hf], [hl, low, hb], [hl, t, hb], [hl, t, hf]); inward([hr, low, hb], [hr, low, hf], [hr, t, hf], [hr, t, hb]);
  const rim: V3[] = [[hl, t + 0.3, hf], [hr, t + 0.3, hf], [hr, t + 0.3, hb], [hl, t + 0.3, hb], [hl, t + 0.3, hf]];
  return [paint({ points, faces }, color), paint({ points: bowl, faces: sides }, flat(basin)), stroke(rim, 0.9), paint(lathe((hl + hr) / 2, low + 0.1, (hb + hf) / 2, [[0, 4.5], [0.5, 4]]), flat(BLACK)), ...edge];
}
/** Ein schlanker Hahn. */
export const tap = (x: number, y: number, z: number, color: Tone): Mesh[] => [paint(tube([[x, y, z], [x, y + 36, z], [x, y + 46, z + 5], [x, y + 50, z + 14], [x, y + 46, z + 23], [x, y + 38, z + 25]], [2, 2, 2, 2, 2, 2], 9), color), paint(lathe(x, y, z, [[0, 4.4], [2, 4.4], [2.6, 3]], 14), color), paint(pill([x + 2, y + 12, z], [x + 9, y + 14, z + 1], 1.2, 1.2, 7), color)];
/** Kochfeld aus Glas mit vier Ringen; in der Mitte zieht es den Dampf ab. */
export function hob(x: number, y: number, z: number, w: number, d: number): Mesh[] {
  const ring = (cx: number, cz: number, r: number) => paint(tube(many(21, (n): V3 => [cx + Math.cos((n / 20) * 6.2832) * r, y + 1.7, cz + Math.sin((n / 20) * 6.2832) * r]), many(21, () => 0.5), 5, { start: false, end: false }), tone("#8d93a8", "#5d6277", -1));
  return [plank(x - w / 2, x + w / 2, y, y + 1.5, z - d / 2, z + d / 2, BLACK), ...[[-0.3, -0.24, 11], [-0.3, 0.24, 13], [0.3, -0.24, 12]].map(([u, v, r]) => ring(x + u * w, z + v * d, r)), plank(x - 4, x + 4, y + 1.4, y + 2, z - d * 0.34, z + d * 0.34, DEEP), ...many(5, (n) => stroke([[x - 3.4, y + 2.2, z - d * 0.28 + n * d * 0.14], [x + 3.4, y + 2.2, z - d * 0.28 + n * d * 0.14]], 0.45))];
}
/** Eine Leuchtleiste. */
export const strip = (from: V3, to: V3, hex: string, r = 1.4): Mesh => paint(pill(from, to, r, r, 7), lit(hex));
/** Topf und Kessel, wie sie heute stehen: Der Rand des Topfs ist `POT`. */
export const cookware = (pot: Tone, kettle: Tone, y = 73.4): Mesh[] => [
  paint(lathe(-95, y, -456, [[0, 13], [2, 15], [15, 12.5], [22, 7], [24, 3], [26, 2.6], [28, 1]]), kettle), paint(tube([[-106, y + 14, -456], [-112, y + 20, -454]], [2.6, 1.6], 8), kettle), paint(tube([[-84, y + 16, -456], [-78, y + 24, -456], [-84, y + 32, -456], [-95, y + 33, -456]], [1.5, 1.5, 1.5, 1.5], 7), INK),
  paint(lathe(-53, y, -425, [[0, 20], [2, 23], [24, 24], [27, 25], [27, 21.5], [20, 21]]), pot), paint(lathe(-53, y + 18.6, -425, [[0, 21.5], [1, 3]]), tone("#ffb24a", "#e0872a", -1)), ...[-1, 1].map((s) => paint(tube([[-53 + s * 23, y + 20, -429], [-53 + s * 31, y + 20, -425], [-53 + s * 23, y + 20, -421]], [2, 2, 2], 7), pot)),
];
export const herbs = (x: number, y: number, z: number, color: Tone, green: Tone, size = 1): Mesh[] => [paint(lathe(x, y, z, [[0, 8 * size], [1, 9 * size], [16 * size, 10.5 * size], [17 * size, 10.5 * size], [17 * size, 9 * size], [14 * size, 8.6 * size]]), color), ...many(8, (n) => paint(ball([x + Math.sin(n * 2.4) * 9 * size, y + (24 + 10 * ((n * 7) % 5) / 5) * size, z + Math.cos(n * 2.4) * 7 * size], [6.6 * size, 5.6 * size, 5.6 * size], 10, 7), green))];
export const bowl = (x: number, y: number, z: number, color: Tone): Mesh[] => [paint(lathe(x, y, z, [[0, 11], [2, 14], [9, 26], [12, 29], [12, 27], [5, 18]]), color), ...[[-8, 15, 0, 0], [7, 15, -4, 1], [1, 16, 8, 2], [0, 24, 0, 0]].map(([a, h, c, kind]) => paint(ball([x + a, y + h, z + c], [8.6, 8.2, 8.6], 14, 10), [tone("#ffc94a", "#e09a1f"), tone("#7fc25b", "#54903a"), tone("#ff9a4d", "#dd6d22")][kind]))];
/** Die Lücke unter dem Schrank: ein dunkler Sockel, zurückgesetzt. */
export const plinth = (l: number, r: number, back: number, front: number, high = 7): Mesh => plank(l, r, 0, high, back, front - 9, DEEP);

// --- Kühlschrank: gleiche Masse wie heute, damit Tür, Zettel und Griff passen -----------------------------------
export const fridge = ({ x, left, right, front: fz }: { x: number; left: number; right: number; front: number }, shell: Tone, metal: Tone): Mesh[] => {
  const green = tone("#2f9e7e", "#1c6b57"), red = tone("#ff6f52", "#d1452c"), yellow = tone("#ffc94a", "#e09a1f"), white = tone("#ffffff", "#c9d8e6"), inside = tone("#eefaff", "#c5e2ee", -1);
  return [
    // oben zu: ein Korpus, davor die Tür als eigene Platte mit Fuge
    plank(left, right, 148, 304, fz - 104, fz - 1.5, shell), paint(block(x, 150.5, fz + 5.5, right - left, 153.5, 13, 2, 14), shell),
    plank(left, right, 3, 12, fz - 104, fz - 1, shell), ...[[left, left + 9], [right - 9, right]].map(([a, b]) => plank(a, b, 12, 148, fz - 104, fz - 1, shell)), plank(left + 8, right - 8, 12, 148, fz - 104, fz - 96, inside),
    ...[11, 59, 105].map((y) => plank(left + 9, right - 9, y, y + 2.6, fz - 95, fz - 7, tone("#ffffff", "#bcd8e4"))),
    paint(pill([left + 13, 166, fz + 15.6], [left + 13, 206, fz + 15.6], 1.9, 1.9, 9), metal), ...[170, 202].map((y) => paint(pill([left + 13, y, fz + 11], [left + 13, y, fz + 15.6], 1.2, 1.2, 7), metal)),
    paint(block(x - 32, 14, fz - 40, 20, 36, 20, 1.2), white), paint(lathe(x - 6, 14, fz - 40, [[0, 9], [24, 9], [32, 4], [42, 4]]), green), ...[18, 35, 27].map((a, n) => paint(ball([x + a, 23 + (n === 2 ? 13 : 0), fz - 36], [9, 8.6, 9], 12, 8), n ? red : green)),
    paint(block(x - 22, 62, fz - 40, 40, 18, 26, 1.4), yellow), paint(lathe(x + 22, 62, fz - 40, [[0, 15], [22, 17], [24, 15]]), white), paint(lathe(x - 10, 108, fz - 40, [[0, 22], [10, 30], [12, 28]]), white), paint(ball([x - 10, 123, fz - 40], [20, 12, 18], 14, 8), green),
  ];
};
/** Die untere Tür um ihr Scharnier, mit demselben Griffpunkt wie heute (`HANDLE`). */
export const fridgeFront = (shell: Tone, metal: Tone): Mesh[] => [paint(block(-62, 0, 6, 126, 135, 12, 2, 14), shell), paint(pill([-112, 58, 16], [-112, 98, 16], 1.9, 1.9, 9), metal), ...[62, 94].map((y) => paint(pill([-112, y, 11], [-112, y, 16], 1.2, 1.2, 7), metal)), paint(block(-62, 14, -2.5, 96, 20, 9, 1.4, 7), tone("#ffffff", "#c9d8e6"))];

// --- Tische ------------------------------------------------------------------------------------------------------
/** C-Bein: Fuss am Boden, Säule hinten, Arm unter der Platte. Vorn bleibt Platz für die Knie. */
export const cLeg = (x: number, back: number, front: number, high: number, color: Tone, w = 7): Mesh[] => [plank(x - w / 2, x + w / 2, 0, 4.4, back, front, color), plank(x - w / 2, x + w / 2, 4.2, high - 4, back + 12, back + 22, color), plank(x - w / 2, x + w / 2, high - 4.4, high, back + 3, front - 8, color), stroke([[x - w / 2, 4.4, front], [x + w / 2, 4.4, front]], 0.8)];
/** Unter der Platte: Wanne für die Kabel, ein Strang zum Boden, die Leiste mit Steckern. */
export const cables = (l: number, r: number, high: number, back: number, down: number, color: Tone): Mesh[] => [plank(l, r, high - 11, high - 9.6, back + 4, back + 18, color), plank(l, r, high - 11, high - 4, back + 17, back + 18.2, color), plank(l + 20, l + 62, high - 9.6, high - 5.6, back + 7, back + 14, tone("#f4f2ee", "#c8c4bd")), paint(tube([[down, high - 9, back + 10], [down + 1, high * 0.5, back + 9], [down - 1, 6, back + 7], [down - 6, 2.4, back + 3]], [2.6, 2.4, 2.4, 2.2], 8), BLACK), ...many(5, (n) => paint(lathe(down, 9 + n * (high - 22) / 5, back + 8.6, [[0, 3.1], [1.6, 3.1]], 12), color))];
/** Tastatur: flach, kurze Reihen. */
export const keyboard = (x: number, y: number, z: number, w: number, base: Tone, keys: readonly Tone[], yaw = 0): Mesh[] => { const put = (s: Shape) => spun(s, [x, y, z], yaw); return [paint(put(block(0, 0, 0, w, 3.2, 27, 1, 14)), base), ...many(3, (row) => many(10, (n) => paint(put(block(-w * 0.43 + (n * w * 0.86) / 9, 2.8, -7.6 + row * 7.6, w * 0.076, 1.6, 5.6, 0.5, 9)), flat(keys[(n * 3 + row) % 11 === 0 ? 1 : (n + row * 2) % 7 === 0 ? 2 % keys.length : 0])))).flat()]; };
export const mouse = (x: number, y: number, z: number, color: Tone): Mesh => paint(ball([x, y + 2, z], [5.8, 3.8, 9], 14, 8), color);
/** Schirmarm: Klemme an der Tischkante, Säule, zwei Glieder, Platte hinter dem Schirm. */
export const monitorArm = (clamp: V3, high: number, elbow: V3, plate: V3, color: Tone): Mesh[] => { const [x, y, z] = clamp, top: V3 = [x, high, z]; return [plank(x - 6, x + 6, y - 7, y + 2, z - 6, z + 7, color), paint(pill([x, y, z], [x, high + 5, z], 2.6, 2.6, 10), color), paint(pill(top, elbow, 2.7, 2.5, 9), color), paint(pill(elbow, plate, 2.5, 2.3, 9), color), paint(lathe(x, high - 4, z, [[0, 4.4], [8, 4.4]], 14), color), paint(lathe(elbow[0], elbow[1] - 4, elbow[2], [[0, 4], [8, 4]], 14), color), plank(plate[0] - 9, plate[0] + 9, plate[1] - 9, plate[1] + 9, plate[2], plate[2] + 2.4, color)]; };
/** Ein Lüfter: Ring und Flügel, auf der Ebene z, schaut nach vorn. */
const fan = (x: number, y: number, z: number, r: number, glow: Tone): Mesh[] => [paint(tube(many(21, (s): V3 => [x + Math.cos((s / 20) * 6.2832) * r, y + Math.sin((s / 20) * 6.2832) * r, z]), many(21, () => 1.3), 6, { start: false, end: false }), glow), ...many(3, (k) => stroke([[x, y, z], [x + Math.cos(k * 2.09 + 0.4) * r * 0.75, y + Math.sin(k * 2.09 + 0.4) * r * 0.75, z]], 1))];
/**
 * Der Rechner steht quer, sein Seitenfenster schaut zu uns: ein Rahmen, dahinter Platine, Kühler, Grafikkarte und Lüfter.
 */
export function tower({ l, r, b, t, back, front }: Box, shell: Tone, inner: Tone, glow: readonly Tone[]): Mesh[] {
  const s = 2.6, foot = b + 15, w = r - l, dark = DEEP, board: Tone = tone("#3b4256", "#2a3043", -1);
  return [
    plank(l, r, t - s, t, back, front, shell), plank(l, r, b + 2, b + 2 + s, back, front, shell), plank(l, l + s, b + 2, t, back, front, shell), plank(r - s, r, b + 2, t, back, front, shell), plank(l + s, r - s, b + 3, t - s, back, back + 2, flat(inner)), ...[[l + 5, front - 6], [r - 5, front - 6], [l + 5, back + 6], [r - 5, back + 6]].map(([x, z]) => plank(x - 3, x + 3, b, b + 2, z - 3, z + 3, dark)),
    // Netzteilabdeckung, Platine, Kühler, Speicher, Grafikkarte
    plank(l + s, r - s, b + 4, foot, back + 2, front - 3, shell), plank(l + w * 0.2, r - 8, foot + 2, t - 6, back + 2, back + 4, board), ...fan(l + w * 0.48, t - 22, back + 12, 8.6, glow[0]), ...many(3, (n) => plank(l + w * 0.7 + n * 4, l + w * 0.7 + n * 4 + 1.8, t - 31, t - 12, back + 4, back + 8, glow[1] ?? glow[0])),
    plank(l + w * 0.24, r - 5, foot + 8, foot + 16, back + 4, front - 9, tone("#565c72", "#3c4156")), plank(l + w * 0.3, r - 12, foot + 11, foot + 12.8, front - 9.2, front - 8.4, glow[0]),
    // Lichtbahn auf der Scheibe, mit trockenem Pinsel
    ...[[0.58, 0.5], [0.68, 0.32]].map(([u, len]) => { const x = l + w * u; return paint(tube([[x, t - 7, front - 1], [x - w * len * 0.5, t - 7 - (t - b) * len, front - 1]], [0.9, 0.3], 5), tone("#ffffff", "#ffffff", -1)); }),
  ];
}
/** Kopfhörer, der an einem Haken hängt: Bügel oben, zwei Muscheln. */
export const headset = (x: number, y: number, z: number, shell: Tone, pad: Tone): Mesh[] => [paint(tube(many(11, (n): V3 => { const a = Math.PI * (n / 10); return [x - Math.cos(a) * 15, y - 16 + Math.sin(a) * 16, z]; }), many(11, () => 2.1), 8), shell), ...[-1, 1].flatMap((s) => [paint(spun(lathe(0, 0, 0, [[0, 6], [1, 8], [6, 8], [7, 6]], 16), [x + s * 15, y - 21, z], 0, 0, (s * Math.PI) / 2), pad), paint(spun(lathe(0, 0, 0, [[0, 6.4], [3, 6]], 16), [x + s * 21, y - 21, z], 0, 0, (-s * Math.PI) / 2), shell)])];
/** Schreibtischleuchte: Fuss, Stab, ein waagerechter Balken, der nach unten leuchtet. Der Kopf ist dort, wo heute die Lampe hängt. */
export const beamLamp = (x: number, y: number, z: number, color: Tone, long = 62, high = 94): Mesh[] => [paint(lathe(x, y, z, [[0, 13], [2.4, 13], [3.2, 11.5]]), color), paint(pill([x, y + 2, z], [x, y + high, z], 1.7, 1.7, 9), color), paint(block(x + long / 2 - 8, y + high - 1, z + 2, long, 4, 9, 1, 12), color), paint(block(x + long / 2 - 2, y + high - 2.6, z + 2, long - 18, 2, 6, 0.4, 12), lit("#fff3c4"))];
/** Ein flacher Schirm von hinten, auf einem schlanken Fuss. */
export const screenBack = (at: V3, yaw: number, shell: Tone, foot: Tone): Mesh[] => { const put = (s: Shape) => spun(s, at, yaw); return [paint(put(block(0, 22, 0, 126, 72, 3.4, 1.4, 18)), shell), paint(put(block(0, 36, -3.6, 54, 40, 5, 1.8, 12)), shell), paint(put(slab(-4.5, 4.5, 2, 52, -9.5, -6.5)), foot), paint(put(block(0, 0, -6, 44, 2.4, 26, 0.8, 14)), foot), paint(put(slab(-12, 12, 47, 49, -6.6, -6)), { ...foot, gloss: -1 })]; };
/** Senkrechte Leisten nebeneinander, wie an einer Kochinsel. */
export const slats = (l: number, r: number, b: number, t: number, z: number, color: Tone, step = 7, deep = 2.4): Mesh[] => { const count = Math.round((r - l) / step), w = (r - l) / count; return many(count, (n) => plank(l + n * w + 0.9, l + (n + 1) * w - 0.9, b, t, z - deep, z, color)); };
/** Im Schubkasten: Stifte, Heft, Schachtel. */
export const stationery = (colors: readonly Tone[]) => ({ l, r, b, back, front }: Box): Mesh[] => [plank(l + 1, l + (r - l) * 0.46, b, b + 2.6, back, front - 2, colors[0]), plank(l + 2.4, l + (r - l) * 0.42, b + 2.6, b + 4.4, back, front - 4, colors[1]), ...many(3, (n) => paint(pill([l + (r - l) * 0.58 + n * 5, b + 1.6, back + 1], [l + (r - l) * 0.56 + n * 5, b + 1.6, front - 3 - n * 2], 1.1, 1.1, 6), colors[(n + 1) % colors.length]))];
export const cutlery = ({ l, r, b, back, front }: Box): Mesh[] => [...[0.24, 0.5, 0.76].map((u) => plank(l + (r - l) * u - 0.6, l + (r - l) * u + 0.6, b, b + 6, back, front, BEECH)), ...many(8, (n) => paint(pill([l + (r - l) * (0.07 + 0.25 * Math.floor(n / 2)) + (n % 2) * 6, b + 1.6, back + 1], [l + (r - l) * (0.07 + 0.25 * Math.floor(n / 2)) + (n % 2) * 6, b + 1.6, front - 3], 1.1, 1.5, 6), STEEL))];
/** Runder Tisch: dünne Platte, schlanker Fuss. */
export const roundTable = (x: number, z: number, high: number, r: number, top: Tone, foot: Tone): Mesh[] => [paint(lathe(x, high - 4, z, [[0, r - 3], [1, r - 0.6], [3, r], [4, r - 0.8]], 40), top), paint(lathe(x, 0, z, [[0, r * 0.5], [1.6, r * 0.5], [3, r * 0.42], [8, 7], [20, 4.2], [high - 12, 4.2], [high - 4, 12]], 28), foot)];
/** Hocker mit Mulde und schlanken Beinen. Die Höhe bleibt, sonst passt er nicht darauf. */
export const seat = (x: number, z: number, high: number, top: Tone, leg: Tone): Mesh[] => [paint(lathe(x, high - 6, z, [[0, 18], [1, 22], [4, 24.4], [6, 23.6], [6, 20], [5, 6]], 28), top), ...many(4, (n) => { const a = n * 1.5708 + 0.785; return paint(pill([x + Math.cos(a) * 13, high - 5, z + Math.sin(a) * 13], [x + Math.cos(a) * 20, 0, z + Math.sin(a) * 20], 1.7, 1.4, 7), leg); }), paint(tube(many(17, (n): V3 => [x + Math.cos((n / 16) * 6.2832) * 17, 14, z + Math.sin((n / 16) * 6.2832) * 17]), many(17, () => 1.1), 6, { start: false, end: false }), leg)];
/** Hängelampen: ein Zylinder oder eine flache Glocke. Sie hängen an der Decke und gehen mit ihr. */
export const hung = (kind: "stab" | "glocke", x: number, z: number, y: number, color: Tone): Mesh[] => hull("lid", [paint(pill([x, y + 20, z], [x, ROOM.high, z], 0.9, 0.9, 6), INK), ...(kind === "stab"
  ? [paint(lathe(x, y, z, [[0, 7.5], [1, 8], [40, 8], [41, 7]], 20), color), paint(lathe(x, y - 1.6, z, [[0, 5.6], [1.6, 6]], 16), lit("#fff0b8"))]
  : [paint(lathe(x, y, z, [[0, 39], [1.5, 40], [7, 37], [16, 26], [22, 12], [24, 5], [30, 4]], 36), color), paint(ball([x, y + 2, z], [12, 6, 12], 16, 9), lit("#fff0b8"))])]);

// --- Gaming-Platz ------------------------------------------------------------------------------------------------
/** Dieselben Dinge gedreht und an ihrem Platz: für Möbel, die schräg stehen. */
export function turned(meshes: readonly Mesh[], [x0, y0, z0]: V3, yaw: number): Mesh[] {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  for (const { data } of meshes) for (let at = 0; at < data.length; at += STRIDE) { for (const k of [0, 3, 6]) { const [x, z] = [data[at + k], data[at + k + 2]]; data[at + k] = x * c + z * s; data[at + k + 2] = -x * s + z * c; } data[at] += x0; data[at + 1] += y0; data[at + 2] += z0; }
  return [...meshes];
}
type P = readonly [x: number, z: number];
/** Ein flaches Band zwischen zwei Linien, mit Dicke. `near` ist die Seite zu ihm, `far` die zur Wand, gleich viele Punkte. */
export function band(near: readonly P[], far: readonly P[], b: number, t: number): Shape {
  const points: V3[] = near.flatMap(([x, z], n): V3[] => [[far[n][0], t, far[n][1]], [x, t, z], [x, b, z], [far[n][0], b, far[n][1]]]), faces: [number, number, number][] = [], last = (near.length - 1) * 4;
  // Nach aussen schaut, was von der Mitte weg zeigt: Die Linien laufen von rechts nach links.
  for (let n = 0; n < near.length - 1; n += 1) for (let k = 0; k < 4; k += 1) { const a = n * 4 + k, e = n * 4 + ((k + 1) % 4); faces.push([a, e + 4, e], [a, a + 4, e + 4]); }
  faces.push([0, 1, 2], [0, 2, 3], [last, last + 2, last + 1], [last, last + 3, last + 2]); return { points, faces };
}
/** Die Vorderkante des Ecktischs: ein Stück gerade, dann schräg oder als Bucht um ihn herum, dann der Flügel nach vorn. `bay` 0 ist eine klare Kante. */
export function cornerLine(right: number, wing: number, front: number, bay: number, count = 18): { near: P[]; far: P[]; bend: (t: number, off: number) => P } {
  const a: P = [-128, -388], e: P = [wing, -282], m: P = [(a[0] + e[0]) / 2 - 0.56 * bay, (a[1] + e[1]) / 2 - 0.82 * bay];
  const at = (t: number): P => [0, 1].map((n) => (1 - t) ** 2 * a[n] + 2 * t * (1 - t) * m[n] + t * t * e[n]) as unknown as P;
  const bend = (t: number, off: number): P => { const [p, q] = [at(Math.max(0, t - 0.01)), at(Math.min(1, t + 0.01))], [dx, dz] = [q[0] - p[0], q[1] - p[1]], long = Math.hypot(dx, dz), [x, z] = at(t); return [x - (dz / long) * off, z + (dx / long) * off]; };
  const near: P[] = [[right, a[1]], ...many(count + 1, (n) => at(n / count)), [wing, front]], far: P[] = [[right, -476], ...many(count + 1, (n): P => { const t = n / count; return t < 0.5 ? [a[0] + (-382 - a[0]) * t * 2, -476] : [-382, -476 + (e[1] + 476) * (t - 0.5) * 2]; }), [-382, front]];
  return { near, far, bend };
}
/** Ein Tisch über Eck samt Tuschestrich auf seiner Kante. */
export const cornerTop = ({ near, far }: { near: readonly P[]; far: readonly P[] }, b: number, t: number, color: Tone): Mesh[] => [paint(band(near, far, b, t), color), stroke([...near.map(([x, z]): V3 => [x, t, z + 0.1]), [far[far.length - 1][0], t, far[far.length - 1][1] + 0.1]], 1.3)];
/** Gaming-Stuhl mit niedriger Lehne: Von hinten sieht man seinen Kopf darüber. Er schaut nach `yaw`. */
export function racer(at: V3, yaw: number, high: number, color: Tone, accent: Tone, metal: Tone): Mesh[] {
  const put = (s: Shape) => spun(s, at, yaw), lean = (s: Shape, side = 0) => put(placed(s, chain(move(0, high + 1, -28), turn(-0.14, side * 0.3, 0))));
  return [
    ...many(5, (n) => { const a = (n / 5) * 6.2832 + 0.3, [s, c] = [Math.sin(a), Math.cos(a)]; return [paint(put(tube([[0, 8.6, 0], [s * 33, 6, c * 33]], [3.4, 2.4], 7)), metal), paint(put(ball([s * 34, 3.4, c * 34], [3.4, 3.4, 3.4], 9, 6)), BLACK)]; }).flat(), paint(put(pill([0, 8, 0], [0, high - 6, 0], 3.2, 3.2, 9)), metal),
    paint(put(block(0, high - 8, 2, 46, 11, 58, 3, 7)), color), ...[-1, 1].map((s) => paint(put(block(s * 27, high - 8, 2, 12, 15, 54, 4, 5)), accent)),
    paint(lean(block(0, 0, 0, 44, 62, 9, 3, 7)), color), ...[-1, 1].map((s) => paint(lean(block(s * 26, 3, 3, 11, 50, 13, 4, 5), s), accent)), ...[-9, 9].map((x) => paint(lean(slab(x - 2, x + 2, 6, 58, -5.2, -4.4)), flat(accent))),
  ];
}
/** Sitzsack wie heute, aber drehbar: Vorn ist +z. */
export const beanbag = (at: V3, yaw: number, color: Tone): Mesh[] => turned([paint(loft([[0, 40], [6, 55], [20, 61], [36, 55], [44, 44], [48, 30], [47, 12]].map(([y, r], n) => ring(24, [r, r * 0.94], 2.2, (a, b): V3 => [a, y, -b - n * 1.5]))), color), paint(loft([[0, 20], [14, 34], [34, 34], [54, 24], [66, 8]].map(([y, r]) => ring(20, [r, r * 0.55], 2.2, (a, b): V3 => [a, 22 + y, -34 - b - y * 0.1]))), color)], at, yaw);
/** Fernseher auf einem Lowboard mit Konsole. Das Bild kommt später davor: Breite 116, Höhe 65, Unterkante 38 (`TV`). */
export const television = (at: V3, yaw: number, shell: Tone, low: Tone, front: Tone, joint: Tone, legs: Tone): Mesh[] => turned([
  plank(-58, 58, 0, 5, -14, 12, legs), ...cabinet({ l: -66, r: 66, b: 5, t: 29, back: -20, front: 20 }, low, [[-63.6, 0], [0, 63.6]].map(([l, r]): Front => ({ l, r, b: 7.4, t: 26.6, color: front, grip: "glatt" })), { joint }),
  plank(-16, 16, 29, 30.6, -12, 8, shell), plank(-4, 4, 30, 42, -6, -2, shell), plank(-60.5, 60.5, 35.5, 105.5, -5, -1, shell), plank(36, 58, 29, 33.4, 2, 17, tone("#f4f2ee", "#c8c4bd")), stroke([[37, 31, 17.2], [57, 31, 17.2]], 0.5),
], at, yaw);
