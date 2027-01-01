import type { Hat, Outfit, Tint, Worn } from "@/components/kleider";
import { GOLD, INK } from "@/components/kopf";
import { ball, hoop, join, loft, mirror, paint, patch, pill, placed, ring, tone, tube, turned, type Mesh, type Shape, type Tone } from "@/figur3d/formen";
import { headphones, ink, mirrored, nightcap, skin, SLEEVE, TONES, TORSO, torsoFront, TROUSER } from "@/figur3d/koerper";
import { chain, clamp, move, pivot, turn, type V3 } from "@/figur3d/mathe";

/**
 * Damons Kleider, genäht in den Maßen seines Körpers (`koerper.ts`). Ein
 * Kostüm besteht aus dem, was am Oberkörper hängt, dem, was auf dem Kopf sitzt,
 * und den Farben von Ärmeln und Hose.
 */

const { white, cream, gold, plum } = TONES;
const inked = tone(INK, INK), silver = tone("#eef1fb", "#a9b2d0", 0.03), leather = tone("#8a5a3b", "#5e3a26"), black = tone("#3a3247", "#221c2c");
/** Aufgemaltes: liegt flach auf und bekommt keine eigene Kontur. */
const flat = (tint: Tint): Tone => tone(...tint, -1);
const darker = ([, dark]: Tint): Tint => [dark, `#${[1, 3, 5].map((at) => Math.round(Number.parseInt(dark.slice(at, at + 2), 16) * 0.74).toString(16).padStart(2, "0")).join("")}`];
const wide = (c: number, corner: number) => Math.sign(c) * Math.abs(c) ** (2 / corner);

// --- Werkzeug des Schneiders -----------------------------------------------------
/** Wie breit und tief der Rumpf in dieser Höhe ist. */
function girth(y: number): [number, number] {
  const over = clamp(TORSO.findIndex(([height]) => height >= y), 1, TORSO.length - 1), [low, high] = [TORSO[over - 1], TORSO[over]], t = clamp((y - low[0]) / (high[0] - low[0]), 0, 1.6);
  return [low[1] + (high[1] - low[1]) * t, low[2] + (high[2] - low[2]) * t];
}
/** Ein Ring auf dem Kopf. Vorn liegt er höher als hinten, damit der Schirm frei bleibt. */
const rim = (half: readonly [number, number], y: number, { corner = 2.4, tilt = 0.13, z = -2, count = 36 } = {}) => ring(count, half, corner, (a, b): V3 => [a, y - tilt * b, z - b]);
type Level = readonly [y: number, x: number, z: number];
const dome = (levels: readonly Level[], options?: Parameters<typeof rim>[2]) => loft(levels.map(([y, x, z]) => rim([x, z], y, options)));
/** Ein Band rund um den Kopf: innen offen, sonst läge ein Deckel auf der Stirn. */
const band = (levels: readonly Level[], options?: Parameters<typeof rim>[2]) => loft([...levels, levels[0]].map(([y, x, z]) => rim([x, z], y, options)), { start: false, end: false });

/** Ein Stück Stoff vorn auf dem Rumpf: `wide` ist die halbe Breite in jeder Höhe, `off` der Abstand vom Pulli. */
function front(from: number, to: number, half: (v: number) => number, off: number | ((u: number, v: number) => number), { columns = 12, rows = 8, deep = 3 } = {}): Shape {
  const place = (u: number, v: number, out: number): V3 => { const [x, y] = [u * half(v), from + (to - from) * v]; return [x, y, torsoFront(x, y) + out]; };
  return patch(columns, rows, (u, v) => place(u, v, typeof off === "number" ? off : off(u, v)), (u, v) => place(u, v, -deep));
}
/** Eine offene Hülle um den Rumpf: Kittel, Weste. `gap` ist die halbe Öffnung vorn in Bogenmass. */
function shell(from: number, to: number, off: (v: number) => number, gap: (v: number) => number, thick = 2, columns = 36, rows = 9): Shape {
  const place = (u: number, v: number, out: number): V3 => {
    const y = from + (to - from) * v, [x, z] = girth(y), open = gap(v), angle = open + ((u + 1) / 2) * (Math.PI * 2 - 2 * open);
    return [wide(Math.sin(angle), 2.4) * (x + off(v) + out), y, wide(Math.cos(angle), 2.4) * (z + off(v) + out)];
  };
  return patch(columns, rows, (u, v) => place(u, v, 0), (u, v) => place(u, v, -thick));
}
/** Ein Gürtel: ein Band um den Rumpf. */
const belt = (from: number, to: number, off: number) => loft([[from, 0], [from + 0.8, off], [to - 0.8, off], [to, 0]].map(([y, out]) => { const [x, z] = girth(y); return ring(32, [x + out, z + out], 2.4, (a, b): V3 => [a, y, -b]); }));
/** Eine Linie auf dem Rumpf, etwa eine Naht oder ein Gurt. */
const onFront = (line: readonly (readonly [number, number])[], r: number, off: number, color: Tone, around = 8) => paint(tube(line.map(([x, y]): V3 => [x, y, torsoFront(x, y) + off]), line.map(() => r), around), color);
/** Viele Zwischenpunkte auf einer Kurve durch diese Stützen. */
function smooth(knots: readonly V3[], steps = 5): V3[] {
  const at = (index: number) => knots[clamp(index, 0, knots.length - 1)];
  return knots.slice(0, -1).flatMap((_, k) => Array.from({ length: steps }, (_, step): V3 => {
    const t = step / steps, [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    return [0, 1, 2].map((i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3)) as unknown as V3;
  })).concat([knots[knots.length - 1]]);
}
/** Ein Schlauch durch diese Stützen, dessen Dicke gleichmässig wechselt. */
const hose = (knots: readonly V3[], from: number, to = from, around = 10) => { const line = smooth(knots); return tube(line, line.map((_, step) => from + (to - from) * (step / (line.length - 1))), around); };
const loop = (count: number, place: (angle: number) => V3, r: number, around = 9) => { const line = Array.from({ length: count + 2 }, (_, step) => place((step / count) * Math.PI * 2)); return tube(line, line.map(() => r), around); };
/** Ein Quader mit runden Ecken. */
function block([x, y, z]: V3, half: V3, corner = 5): Shape {
  const level = (size: number, h: number) => ring(24, [half[0] * size, half[2] * size], corner, (a, b): V3 => [x + a, y + h, z - b]);
  return loft([level(0.86, -half[1]), level(1, -half[1] * 0.84), level(1, half[1] * 0.84), level(0.86, half[1])]);
}

// --- Hüte -----------------------------------------------------------------------------
function ribbed(color: Tint, [y0, y1]: readonly [number, number], half: readonly [number, number], count = 30): Mesh[] {
  return Array.from({ length: count }, (_, step) => {
    const angle = (step / count) * Math.PI * 2, [x, z] = [wide(Math.cos(angle), 2.4) * half[0], wide(Math.sin(angle), 2.4) * half[1]], up = 0.13 * z;
    return paint(pill([x, y0 + up, z - 2], [x, y1 + up, z - 2], 1, 1, 6), flat(darker(color)));
  });
}
function beanie(color: Tint): Mesh {
  return join(
    paint(dome([[166, 42, 36], [174, 43.5, 37.5], [186, 43, 37], [195, 39.5, 34], [202, 32.5, 28], [207, 22.5, 19.5], [209.6, 11, 9.5]]), tone(...color)),
    paint(band([[170, 43, 37], [171.5, 47, 40.5], [181.5, 47.4, 40.8], [184.5, 45, 38.6], [184, 42, 36]]), tone(...color)), ...ribbed(color, [173, 181], [47.3, 40.8]),
    // Ein kleines Schild am Bund, damit man sieht, wo vorn ist.
    paint(patch(6, 3, (u, v) => [15 + u * 6, 178 + v * 8, 39.6 - 0.06 * (15 + u * 6)], (u, v) => [15 + u * 6, 178 + v * 8, 36]), tone("#fff3e6", "#dcc4bd")), paint(pill([12, 182, 39.8], [18, 182, 39.4], 1.3, 1.3, 6), ink),
  );
}
function cap(color: Tint): Mesh {
  // Der Schirm fällt nach vorn ab, sonst sähe man von ihm nur die Kante. Und er sitzt ein wenig schief.
  const at = pivot([0, 176, -2], turn(0, 0.2, -0.05)), dark = tone(...darker(color));
  const visor = (u: number, v: number, drop: number): V3 => {
    const angle = u * 1.12, far = 1 - v, out = far * 30 * Math.cos(u * 1.15) ** 0.5;
    return [Math.sin(angle) * (43 + 0.16 * out), 183 + 3.6 * (1 - u * u) - 10.5 * far ** 1.3 - drop, -2 + Math.cos(angle) * 37 + out];
  };
  const mark = chain(at, move(0, 194, 32.4), turn(-0.42, 0, 0));
  return join(
    paint(placed(dome([[166, 42, 36], [176, 44, 37.8], [187, 43, 37], [197, 38.4, 33.2], [204.5, 29.6, 25.8], [208.8, 16, 14]]), at), tone(...color)),
    paint(placed(patch(20, 7, (u, v) => visor(u, v, 0), (u, v) => visor(u, v, 2.8)), at), dark),
    paint(placed(ball([0, 209.6, -2], [4, 2.6, 4], 12, 8), at), dark),
    ...[-1, 1].map((side) => paint(placed(hose([[side * 2, 209, -2], [side * 19, 205, 8], [side * 30, 193, 22], [side * 34, 184, 26]], 0.9, 0.9, 6), at), flat(darker(color)))),
    paint(placed(ball([0, 0, 0], [10, 8.4, 2.4], 20, 8), mark), white), paint(placed(pill([-4.4, 0, 2.6], [4.4, 0, 2.6], 1.8, 1.8, 8), mark), flat(color)),
  );
}
function hardHat(color: Tint): Mesh {
  const glossy = tone(...color, 0.05), ridge = (x: number, high: number, r: number) => paint(hose(Array.from({ length: 9 }, (_, step): V3 => { const a = (step / 8) * Math.PI; return [x, 177 + Math.sin(a) ** 0.8 * high + 5.4 * Math.cos(a), -2 + Math.cos(a) * 44]; }), r, r, 10), glossy);
  return join(
    paint(dome([[166, 48, 42], [176, 50.5, 44.5], [187, 50, 44], [197, 46.5, 41], [205, 39, 34.4], [211.5, 27.5, 24.4], [214.6, 14, 12.4]]), glossy),
    paint(loft([[172.6, 50, 44, -2], [171.2, 57, 51, 0], [173.4, 59.4, 54, 1.5], [176.4, 58, 52, 0.6], [179, 51, 45, -2]].map(([y, x, z, at]) => rim([x, z], y, { z: at, tilt: 0.1 }))), glossy),
    ridge(0, 38.5, 4.6), ridge(-17, 36, 2.8), ridge(17, 36, 2.8),
  );
}
function bikeHelmet(color: Tint, stripe: Tint): Mesh {
  /** Ein Schlitz über den Helm, von vorn (0) nach hinten (1). */
  const slit = (x: number, from: number, to: number, r: number) => paint(tube(Array.from({ length: 8 }, (_, step): V3 => {
    const angle = (from + ((to - from) * step) / 7) * Math.PI, side = Math.sqrt(1 - (x / 51) ** 2), z = Math.cos(angle) * 46 * side;
    return [x * (0.82 + 0.18 * Math.sin(angle)), 175.5 + Math.sin(angle) ** 0.9 * 36.5 * side + 0.12 * z, -2 + z];
  }), [r * 0.5, r, r, r, r, r, r, r * 0.5], 10), inked);
  return join(
    paint(dome([[164, 46, 42], [175, 50, 46], [186, 50, 46], [195, 46.5, 43], [203, 39, 36], [209, 27.5, 25.4], [212.4, 13, 12]], { tilt: 0.12 }), (face) => tone(...(Math.floor(face / 72) < 1 ? stripe : color), 0.03)),
    slit(0, 0.08, 0.42, 5), slit(0, 0.56, 0.86, 5), ...[-1, 1].flatMap((side) => [slit(side * 19, 0.09, 0.44, 4.6), slit(side * 19, 0.56, 0.84, 4.6), slit(side * 36, 0.12, 0.46, 3.8), slit(side * 36, 0.56, 0.8, 3.4)]),
    // Ein kleiner Schirm über der Stirn.
    paint(patch(16, 4, (u, v) => { const a = u * 0.9, out = 13 * (1 - v) * Math.cos(u * 1.3); return [Math.sin(a) * 50, 183 - 5 * (1 - v), -2 + Math.cos(a) * 46 + out]; }, (u, v) => { const a = u * 0.9, out = 13 * (1 - v) * Math.cos(u * 1.3); return [Math.sin(a) * 50, 180.4 - 5 * (1 - v), -2 + Math.cos(a) * 46 + out]; }), tone(...stripe)),
  );
}
function chefHat(): Mesh {
  const puff = (y: number, r: number, lobes: number) => ring(72, [1, 1], 2, (a, b): V3 => { const angle = Math.atan2(b, a), out = r * (1 + lobes * Math.cos(angle * 9)); return [a * out, y - 0.06 * b * r, -2 - b * out * 0.88]; });
  return join(
    paint(loft([puff(196, 38, 0), puff(200, 46, 0.03), puff(207, 53, 0.06), puff(216, 55, 0.07), puff(224, 50, 0.07), puff(230, 38, 0.06), puff(233.5, 22, 0.03)]), white),
    paint(band([[168, 40, 34], [169.5, 43.5, 37.5], [199, 42.5, 36.5], [200.5, 39, 33]]), white),
    ...Array.from({ length: 15 }, (_, step) => { const angle = (step / 15) * Math.PI * 2, [x, z] = [wide(Math.cos(angle), 2.4) * 43.2, wide(Math.sin(angle), 2.4) * 37.2]; return paint(pill([x, 180 + 0.13 * z, z - 2], [x * 0.985, 196 + 0.13 * z, z * 0.985 - 2], 0.9, 0.9, 6), flat(["#cabcdd", "#b7a8cf"])); }),
  );
}
function mortarboard(color: Tint): Mesh {
  const at = chain(move(0, 199, -2), turn(0.46, 0.5, 0.05));
  const board = loft([-2.4, -1.7, 1.7, 2.4].map((y, level) => ring(32, level % 3 ? [40, 40] : [38.6, 38.6], 14, (a, b): V3 => [a, y, -b])));
  const fringe = hose([[0, 202, -1], [-16, 199.4, 9], [-34, 191.6, 25], [-42, 183, 29], [-43, 172, 29.4]], 1.6, 1.6, 8);
  return join(
    paint(dome([[166, 41, 35], [174, 42.6, 36.6], [188, 40.6, 34.6], [195, 36, 31]]), tone(...color)), paint(placed(board, at), tone(...color), 40),
    paint(placed(ball([0, 2.4, 0], [4.6, 2.8, 4.6], 14, 8), at), gold), paint(fringe, gold), paint(ball([-42, 172, 28], [3.4, 3.4, 3.4], 12, 8), gold), paint(pill([-42, 169, 28], [-42.6, 156, 28.6], 2.8, 5, 12), gold),
  );
}
/** Ein Hut mit Krempe: Strohhut, Wanderhut, Südwester. Die Hörner gehen durch die Krempe. */
function brimmed(color: Tint, ribbon: Tint, brim: readonly Level[], crown: readonly Level[], gloss = 0, straw = false): Mesh {
  const [, bx, bz] = crown[1];
  return join(
    paint(loft(brim.map(([y, x, z]) => rim([x, z], y, { corner: 2.1, tilt: 0.05, z: -1, count: 44 }))), tone(...color, gloss)),
    paint(dome(crown, { corner: 2.2, tilt: 0.07 }), tone(...color, gloss)),
    paint(band([[brim.at(-1)![0] - 1, bx - 2, bz - 2], [brim.at(-1)![0] - 0.5, bx + 1.8, bz + 1.8], [brim.at(-1)![0] + 8, bx + 1, bz + 1], [brim.at(-1)![0] + 8.6, bx - 3, bz - 3]], { corner: 2.2, tilt: 0.07 }), tone(...ribbon)),
    ...(straw ? [0.6, 0.76, 0.91].map((size) => paint(loop(48, (angle) => { const [x, z] = [Math.cos(angle) * 79 * size, -Math.sin(angle) * 68 * size]; return [x, 181.4 + 0.05 * z, -1 + z]; }, 0.8, 6), flat(darker(color)))) : []),
  );
}
const strawHat = (ribbon: Tint) => brimmed(["#f7d685", "#d7a548"], ribbon, [[177, 30, 26], [176.4, 56, 49], [176.2, 78, 67], [178.8, 80, 69], [181, 78, 67], [181, 56, 49], [182, 32, 27]], [[172, 34, 29], [180, 37, 31.6], [194, 36, 30.6], [201.5, 32, 27], [205, 22, 18.6], [205.6, 10, 8]], 0, true);
const ranger = (color: Tint) => brimmed(color, darker(color), [[180, 32, 28], [176, 50, 44], [172.4, 65, 57], [174.4, 67.4, 59.4], [177, 65.6, 57.6], [181, 50, 44], [186, 36, 31]], [[174, 37, 32], [184, 40, 34.4], [196, 38.4, 33], [203, 33, 28.4], [206.4, 22, 19], [206.6, 9, 8]]);
function souwester(color: Tint): Mesh {
  // Vorn hochgeschlagen, hinten lang, damit nichts in den Kragen läuft. Fünf Bahnen laufen oben zusammen.
  const brim = { corner: 2.1, tilt: 0.2, z: -6, count: 44 }, crown = { corner: 2.2, tilt: 0.1 };
  return join(
    paint(loft([[179, 34, 30], [175, 50, 46], [172.6, 63, 62], [175, 66.4, 65.4], [178.6, 64.4, 63.4], [181.4, 50, 46], [185, 38, 33]].map(([y, x, z]) => rim([x, z], y, brim))), tone(...color, 0.05)),
    paint(dome([[170, 41, 36], [182, 44.4, 39], [194, 42, 36.8], [203.6, 34, 29.8], [210, 21.6, 19], [212.4, 9, 8]], crown), tone(...color, 0.06)),
    ...[-0.9, -0.32, 0.32, 0.9].map((a) => paint(hose([[Math.sin(a) * 44.6, 184 + 4 * Math.cos(a), -2 + Math.cos(a) * 39.4], [Math.sin(a) * 42.4, 195 + 4 * Math.cos(a), -2 + Math.cos(a) * 37.4], [Math.sin(a) * 33, 205.4 + 2.6 * Math.cos(a), -2 + Math.cos(a) * 29.4], [Math.sin(a) * 10, 213, -2 + Math.cos(a) * 9]], 1, 1, 6), flat(darker(color)))),
    paint(ball([0, 213, -2], [4, 2.6, 4], 12, 8), tone(...darker(color))),
  );
}
/** Das Stirnband läuft vorn über den Rahmen und hinten um die Röhre. */
function headband(color: Tint): Mesh {
  const at = { corner: 3.3, tilt: 0.05, z: -3 };
  return join(
    paint(band([[171.4, 55, 35.6], [172.4, 60.4, 40.2], [180, 61.4, 41.2], [187, 60, 40], [188.6, 55, 36]], at), tone(...color)),
    paint(loop(44, (angle) => { const [x, z] = [wide(Math.cos(angle), 3.3) * 61.6, -wide(Math.sin(angle), 3.3) * 41.4]; return [x, 180 + 0.05 * z, -3 + z]; }, 2, 6), flat(["#ffffff", "#d3c6e4"])),
    // Hinten verknotet, zwei Enden hängen herunter.
    paint(ball([4, 173, -45], [5.4, 5, 4], 14, 8), tone(...color)), paint(hose([[5, 173, -46], [16, 164, -51], [20, 148, -52]], 3, 3.6, 8), tone(...color)), paint(hose([[3, 172, -46], [4, 158, -53], [-3, 144, -54]], 3, 3.6, 8), tone(...darker(color))),
  );
}
function beret(color: Tint): Mesh {
  const at = pivot([0, 180, -2], turn(0.05, 0, -0.2));
  return join(
    paint(band([[170, 41, 35.5], [171.4, 44.6, 38.6], [180, 45, 39], [181.5, 41, 35.4]]), tone(...darker(color))),
    paint(placed(loft([[177, 40, 34, 2], [180, 54, 46, 6], [186, 59, 49, 8], [193, 55, 46, 8], [199, 41, 35, 7], [202.4, 20, 17, 5]].map(([y, x, z, aside]) => rim([x, z], y, { corner: 2.1, tilt: 0.04 }).map(([a, b, c]): V3 => [a + aside, b, c]))), at), tone(...color)),
    paint(placed(pill([5, 202, -2], [7, 208.6, -2], 2, 1.5, 8), at), tone(...darker(color))),
  );
}
function partyHat(color: Tint): Mesh {
  const around = 28, rows = 9, at = pivot([0, 176, 0], turn(0, 0, -0.1));
  const cone = loft(Array.from({ length: rows }, (_, row) => { const t = row / (rows - 1); return ring(around, [30 * (1 - t) + 1.8, 27 * (1 - t) + 1.8], 2, (a, b): V3 => [a, 170 + t * 66, -b]); }));
  const tones = [tone(...color), tone("#ffffff", "#d3c6e4"), tone("#ffd24d", "#dd9a1c"), tone("#ff8ab0", "#dd5c88")];
  return join(
    paint(placed(cone, at), (face) => tones[Math.floor(face / (around * 2)) % 4], 80),
    paint(placed(ball([0, 238, 0], [8, 8, 8], 14, 10), at), white),
  );
}
function jester(color: Tint): Mesh {
  // Die Hörner stecken in den Zipfeln und biegen sie nach aussen.
  const lobe = (tint: Tint) => join(paint(hose([[-14, 176, -2], [-32, 192, -2], [-47, 209, -1], [-62, 220, 1], [-77, 217, 4], [-87, 204, 7], [-90, 190, 9]], 23, 4.4, 20), tone(...tint)), paint(ball([-90.5, 183, 9.4], [7, 7, 7], 16, 10), gold), paint(pill([-93, 180.6, 15], [-88, 180.6, 15], 1, 1, 6), ink));
  return join(
    lobe(color), mirrored(lobe(["#ffffff", "#d3c6e4"])),
    paint(hose([[0, 176, -4], [1, 200, -10], [3, 218, -14], [8, 232, -12], [17, 237, -6], [25, 231, 0]], 24, 4.4, 20), tone("#ffd24d", "#dd9a1c")), paint(ball([27, 225, 1.4], [6.6, 6.6, 6.6], 16, 10), gold),
    paint(band([[169, 42, 36], [170.6, 47.5, 41], [181, 47.5, 41], [183, 42, 36]]), (face) => tone(...(Math.floor((face % 72) / 2) % 6 < 3 ? color : (["#ffffff", "#d3c6e4"] as Tint)))),
  );
}
const HATS: Record<Hat, (accent: Tint, outfit: Outfit) => Mesh> = {
  muetze: beanie,
  bommelmuetze: (accent) => join(beanie(accent), paint(ball([0, 216, -2], [12, 11.4, 12], 18, 12), white)),
  kappe: cap, helm: hardHat, radhelm: (accent, { cloth }) => bikeHelmet(accent, cloth), kochmuetze: chefHat, doktorhut: mortarboard,
  strohhut: strawHat, wanderhut: ranger, suedwester: souwester, stirnband: headband, barett: beret,
  nikolaus: () => nightcap([tone("#e8432c", "#b02a18"), tone("#e8432c", "#b02a18")]), partyhut: partyHat, narrenkappe: jester,
};

// --- Oberteile ----------------------------------------------------------------------
const body = (tint: Tint) => paint(loft(TORSO.map(([y, x, z]) => ring(32, [x, z], 2.4, (a, b): V3 => [a, y, -b]))), tone(...tint));
/** Was im Ausschnitt zu sehen ist, wenn er den Kopf in den Nacken legt. */
const neck = (color: Tone) => paint(loft([[17, 13, 78], [15.5, 12, 90], [15, 11.5, 99]].map(([x, z, y]) => ring(32, [x, z], 2.2, (a, b): V3 => [a, y, -2 - b]))), color);
/** Die Bauchtasche, in der die Hände stecken, mit der Naht oben und an den Eingriffen. */
function pouch(color: Tone, lift = 0): Mesh[] {
  const width = (v: number) => 24.5 - v * 10, bulge = (u: number, v: number) => lift + 3.4 + (2.6 + 4.4 * (1 - Math.abs(u) ** 4)) * (0.35 + 0.65 * Math.sin(v * Math.PI));
  const seam = (count: number, at: (t: number) => readonly [number, number]) => paint(tube(Array.from({ length: count + 1 }, (_, step): V3 => { const [u, v] = at(step / count), [x, y] = [u * width(v), 38.6 + v * 19]; return [x, y, torsoFront(x, y) + bulge(u, v) - 0.2]; }), Array.from({ length: count + 1 }, () => 1.15), 7), ink);
  return [paint(front(38.6, 57.6, width, bulge, { columns: 14, rows: 7, deep: 2 }), color, 50), seam(14, (t) => [t * 2 - 1, 1]), seam(8, (t) => [-1, t]), seam(8, (t) => [1, t])];
}
/** Das Bündchen unten, gerippt. */
function hem(tint: Tint): Mesh[] {
  const ribs = Array.from({ length: 34 }, (_, step) => { const angle = (step / 34) * Math.PI * 2, [x, z] = [wide(Math.cos(angle), 2.4) * 37.5, wide(Math.sin(angle), 2.4) * 27.5]; return paint(pill([x, 28.8, z], [x, 35, z], 1, 1, 6), flat(darker(tint))); });
  return [paint(loft([[25.4, 33, 23.6], [27.4, 36.6, 26.8], [32, 37.6, 27.6], [36.6, 37, 27.2], [38, 35, 25.4]].map(([y, x, z]) => ring(32, [x, z], 2.4, (a, b): V3 => [a, y, -b]))), tone(...tint)), ...ribs];
}
/** Die Kapuze: vorn ein dicker Kragen, hinten hängt der Beutel. */
const hood = (color: Tone): Mesh[] => [paint(hoop([0, 84.5, 1], [26, 19], [10.5, 8.6], 0.2), color), paint(ball([0, 76, -19], [25, 16, 12.5], 20, 12), color)];
const lace = (x: number, low: number): Mesh[] => [
  paint(tube([[x * 0.9, 76, 27.5], [x, 70, torsoFront(x, 70) + 3], [x * 1.05, low, torsoFront(x, low) + 2.6]], [2.1, 2.1, 2.1], 8), cream),
  paint(pill([x * 1.05, low, torsoFront(x, low) + 2.6], [x * 1.05, low - 3.6, torsoFront(x, low - 3.6) + 2.6], 2.6, 2.6, 8), gold),
];
const buttons = (heights: readonly number[], x = 0) => heights.map((y) => paint(ball([x, y, torsoFront(x, y) + 0.6], [1.5, 1.5, 1], 10, 6), ink));
/** Ein Hemdkragen: der Steg um den Hals und zwei Ecken. */
function collar(tint: Tint): Mesh[] {
  const wing = patch(5, 5, (u, v) => { const w = 2 + 9.5 * v, x = 3 + 7.5 * v + ((u + 1) / 2) * w, y = 70.5 + 13 * v + 1.5 * u; return [x, y, torsoFront(x, Math.min(y, 88)) + 4.6 - 2.2 * v]; }, (u, v) => { const w = 2 + 9.5 * v, x = 3 + 7.5 * v + ((u + 1) / 2) * w, y = 70.5 + 13 * v + 1.5 * u; return [x, y, torsoFront(x, Math.min(y, 88)) + 2 - 2.2 * v]; });
  return [paint(hoop([0, 86.5, 0], [19.5, 14.6], [4.4, 5.4], 0.22), tone(...tint)), paint(wing, tone(...tint), 50), paint(mirror(wing), tone(...tint), 50)];
}
const TOPS: Record<Outfit["top"], (outfit: Outfit) => Mesh[]> = {
  hoodie: ({ cloth, trim, worn = [] }) => [body(cloth), ...hem(trim), ...pouch(tone(...cloth)), ...hood(tone(...cloth)), neck(plum), ...(worn.includes("schal") ? [] : [...lace(-8.6, 62.5), ...lace(8.6, 65)])],
  hemd: ({ cloth, trim, legs, worn = [] }) => [
    body(cloth), neck(skin), ...collar(trim), paint(belt(24.5, 33.5, 1.4), leather), paint(block([0, 29, 28], [5, 3.6, 1.6]), gold), paint(belt(20, 25, 0.4), tone(...legs)),
    ...(worn.includes("krawatte") || worn.includes("schuerze") ? [] : [onFront([[3.4, 34], [3.4, 54], [3, 72]], 0.7, 0.3, ink, 6), ...buttons([40, 50, 60, 69])]),
  ],
  kittel: ({ cloth, trim }) => {
    const open = (v: number) => 0.2 + 0.36 * v ** 2, edge = (side: 1 | -1) => Array.from({ length: 9 }, (_, step): V3 => { const v = step / 8, y = 19 + 67 * v, [x, z] = girth(y), off = 6.4 - 3.4 * v; return [side * wide(Math.sin(open(v)), 2.4) * (x + off), y, wide(Math.cos(open(v)), 2.4) * (z + off)]; });
    const revers = patch(5, 8, (u, v) => { const y = 52 + 34 * v, half = 1 + 6 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62), x = 7.4 + 5.6 * v + half + u * half; return [x, y, torsoFront(Math.min(x, 24), Math.min(y, 88)) + 6.6 - 3 * v]; }, (u, v) => { const y = 52 + 34 * v, half = 1 + 6 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62), x = 7.4 + 5.6 * v + half + u * half; return [x, y, torsoFront(Math.min(x, 24), Math.min(y, 88)) + 3 - 3 * v]; });
    const bag = patch(8, 5, (u, v) => { const [x, y] = [25 + u * 9, 32 + v * 15]; return [x, y, torsoFront(x, y) + 7 + 3.4 * (1 - Math.abs(u) ** 3)]; }, (u, v) => { const [x, y] = [25 + u * 9, 32 + v * 15]; return [x, y, torsoFront(x, y) + 2]; });
    return [
      body(trim), paint(belt(20, 27, 0.4), tone(...trim)), neck(skin), paint(hoop([0, 84, 0], [20, 15], [3.4, 3.4], 0.3), tone(...trim)),
      paint(shell(19, 86, (v) => 6.4 - 3.4 * v, open), tone(...cloth), 60), ...[1, -1].map((side) => paint(tube(edge(side as 1 | -1), Array.from({ length: 9 }, () => 1), 6), flat(darker(cloth)))),
      paint(revers, tone(...cloth), 50), paint(mirror(revers), tone(...cloth), 50), paint(hoop([0, 88, -3], [19, 15], [3.6, 4.6], 0.26), tone(...cloth)),
      paint(bag, tone(...cloth), 50), paint(mirror(bag), tone(...cloth), 50),
    ];
  },
  trikot: ({ cloth, trim, legs }) => [
    body(cloth), neck(skin), paint(hoop([0, 84.6, 0.6], [20, 14.8], [3.2, 3], 0.3), tone(...trim)), paint(belt(20, 32, 1), tone(...legs)), onFront([[-3, 31], [-4, 25]], 1, 2.4, white, 6), onFront([[3, 31], [4, 24]], 1, 2.4, white, 6),
    // Ein Streifen an jeder Seite.
    ...[-1, 1].map((side) => paint(patch(4, 7, (u, v) => { const y = 33 + 42 * v, [x, z] = girth(y), a = 1.32 + 0.2 * u; return [side * wide(Math.sin(side * a), 2.4) * (x + 0.7) * side, y, wide(Math.cos(a), 2.4) * (z + 0.7)]; }, (u, v) => { const y = 33 + 42 * v, [x, z] = girth(y), a = 1.32 + 0.2 * u; return [side * wide(Math.sin(side * a), 2.4) * (x - 2) * side, y, wide(Math.cos(a), 2.4) * (z - 2)]; }), flat(trim))),
  ],
  jacke: ({ cloth, trim, hat, worn = [] }) => [
    body(cloth), ...hem(trim), neck(plum), ...(hat === "suedwester" ? hood(tone(...cloth)) : worn.includes("schal") ? [] : [paint(hoop([0, 86, 0], [21, 15.6], [6, 7.4], 0.2), tone(...trim))]),
    onFront([[0, 38], [0, 52], [0, 66], [0, 78]], 1.9, -0.3, flat(["#fff3e6", "#dcc4bd"]), 8), onFront([[0, 38], [0, 52], [0, 66], [0, 78]], 0.6, 1.5, flat([INK, INK]), 6), paint(pill([0, 75, torsoFront(0, 75) + 2.2], [0, 68.5, torsoFront(0, 68) + 2.4], 1.5, 2.3, 8), flat([GOLD, "#dd9a1c"])),
    ...[-1, 1].map((side) => onFront([[side * 24.5, 57], [side * 28, 50], [side * 30.5, 42]], 1, 0.7, ink, 6)),
  ],
};

/** Ein Gurt, der nicht an der Kleidung liegt, sondern sich mitbewegt: bei der Kamera um den Hals. */
export const LOOSE_STRAP = { tone: black, r: 1.7 };

// --- Was dazukommt ------------------------------------------------------------------
/** Ziffern aus Strichen, aufgedruckt. */
function digits(text: string, size: number, y: number, color: Tone, off: number): Mesh[] {
  const strokes: Record<string, [number, number][][]> = {
    "0": [[[-0.5, 0.2], [-0.5, 0.8], [-0.2, 1], [0.2, 1], [0.5, 0.8], [0.5, 0.2], [0.2, 0], [-0.2, 0], [-0.5, 0.2]]], "1": [[[-0.35, 0.72], [0.05, 1], [0.05, 0]]],
    "2": [[[-0.5, 0.78], [-0.2, 1], [0.25, 1], [0.5, 0.74], [0.3, 0.42], [-0.5, 0], [0.5, 0]]], "4": [[[0.2, 0], [0.2, 1], [-0.5, 0.3], [0.52, 0.3]]], "7": [[[-0.5, 1], [0.5, 1], [-0.1, 0]]],
  };
  return [...text].flatMap((digit, place) => strokes[digit].map((line) => onFront(line.map(([a, b]) => [((place - (text.length - 1) / 2) * 1.45 + a) * size, y + b * size * 1.5] as const), size * 0.17, off, color, 7)));
}
function glasses(round: boolean): Mesh {
  const [x, y, w, h, corner] = round ? [21.5, 139, 17.6, 18.4, 2] : [21.8, 139.5, 18.6, 17.4, 3.4], color = round ? tone("#f0bb4e", "#b98228", 0.02) : tone("#f4f6ff", "#b6bde0", 0.02), r = round ? 1.8 : 2.4;
  const frame = paint(loop(40, (angle) => { const a = wide(Math.cos(angle), corner) * w; return [x + a, y + wide(Math.sin(angle), corner) * h, 39.4 - 0.05 * a]; }, r, 9), color);
  const side = paint(hose([[x + w + 0.4, y + 4, 38.4], [x + w + 7, y + 5, 36.6], [52, y + 5.4, 32.6], [54, y + 5.4, 27]], r * 0.85, r * 0.85, 8), color);
  return join(frame, mirrored(frame), side, mirrored(side), paint(hose([[-(x - w) - 0.4, y + 4, 40], [0, y + 7.4, 41.4], [x - w + 0.4, y + 4, 40]], r * 0.9, r * 0.9, 8), color));
}
const ON_HEAD: Partial<Record<Worn, (outfit: Outfit) => Mesh>> = {
  brille: () => glasses(false),
  nickelbrille: () => glasses(true),
  headset: ({ accent }) => join(headphones(tone(...accent, 0.03), black), paint(hose([[-69, 120, 0], [-73, 104, 16], [-60, 97, 38], [-42, 103, 46]], 1.9, 1.9, 8), black), paint(ball([-39, 104.4, 46.6], [5, 4.2, 4.2], 14, 10), black)),
};
const ON_BODY: Partial<Record<Worn, (outfit: Outfit) => Mesh[]>> = {
  schal: ({ accent }) => {
    const pale: Tint = ["#ffffff", "#d3c6e4"], striped = (every: number) => (face: number) => tone(...(Math.floor(face / every) % 2 ? pale : accent));
    /** Ein Ende hängt vorn herunter, unten mit Fransen. */
    const end = (x: number, low: number, out: number, first: number) => {
      const at = (y: number): V3 => [x, y, torsoFront(x, Math.min(y, 80)) + out], levels = 13;
      const long = loft(Array.from({ length: levels }, (_, step) => { const [cx, y, z] = at(low + (80 - low) * (step / (levels - 1))); return ring(16, [9.4, 3.4], 3, (a, b): V3 => [cx + a, y, z - b]); }));
      return [paint(long, (face) => striped(64)(face + first)), ...[-7, -3.5, 0, 3.5, 7].map((a) => { const [cx, y, z] = at(low); return paint(pill([cx + a, y + 1, z], [cx + a, y - 6, z + 0.5], 1.5, 1.2, 6), tone(...accent)); })];
    };
    return [...end(-2, 47, 4.6, 64), ...end(-14, 40, 6.6, 0), paint(hoop([0, 80.5, 1], [27, 20.4], [10.4, 8.4], 0.2), striped(96)), paint(ball([-9, 74, 30], [10.4, 8.6, 7.4], 18, 12), tone(...accent))];
  },
  halstuch: ({ accent }) => { const red = accent[0] === "#ffffff" ? (["#f25538", "#c13219"] as Tint) : accent; return [paint(hoop([0, 84.5, 0.6], [21, 15.6], [5, 5.4], 0.24), tone(...red)), paint(ball([0, 78, 23], [5, 4.6, 4], 12, 8), tone(...red)), paint(pill([-2, 76, 24], [-7, 66, 26.4], 3, 4.6, 10), tone(...red)), paint(pill([2, 76, 24], [7.6, 67.4, 26.2], 3, 4.6, 10), tone(...darker(red)))]; },
  krawatte: ({ accent }) => {
    const width = (v: number) => (v < 0.16 ? 1 + 6.6 * (v / 0.16) : 7.6 - 3.4 * v), blade = front(37, 75, width, 2.6, { columns: 4, rows: 19 });
    return [paint(blade, (face) => tone(...(face < 152 && Math.floor(face / 8) % 4 === 2 ? (["#ffd8a0", "#e0a868"] as Tint) : accent)), 50), paint(front(74, 81.5, (v) => 3.6 + 2 * v, 4.4, { columns: 4, rows: 3 }), tone(...darker(accent)), 50)];
  },
  ausweis: ({ legs }) => {
    const at = chain(move(15, 45, torsoFront(15, 46) + 4.6), turn(0, 0.3, -0.06));
    return [
      ...[-1, 1].map((side) => paint(hose([[side * 17, 84, 12], [side * 15, 72, torsoFront(15, 72) + 1.4], [side * 5 + 12, 62, torsoFront(13, 62) + 1.8], [15, 55, torsoFront(15, 55) + 2]], 1.1, 1.1, 6), tone(...legs))),
      paint(placed(block([0, 0, 0], [8, 10, 2.6]), at), white), paint(placed(block([0, 6.4, 2.4], [6.8, 2.2, 0.6]), at), flat(["#f25538", "#c13219"])), paint(placed(ball([0, -1.4, 2.6], [3.2, 3.2, 0.6], 14, 6), at), flat(["#5b3164", "#3c1c45"])), paint(placed(pill([-4, -7, 2.7], [4, -7, 2.7], 0.8, 0.8, 6), at), flat(["#b9a6c6", "#9a86a8"])),
    ];
  },
  stethoskop: () => {
    const cord = tone("#33415f", "#1d2740", 0.02), [x, y] = [-12, 60], off = (at: number, high: number, more: number) => torsoFront(at, high) + more;
    return [
      paint(hose([[13, 66, off(13, 66, 8)], [17, 76, off(17, 76, 7)], [20, 86, 11], [17, 92, -8], [0, 93, -17], [-17, 92, -8], [-20, 86, 11], [-16, 76, off(17, 76, 7)], [-13, 68, off(13, 68, 8)], [x, y + 3, off(12, y, 9)]], 2.1, 2.1, 9), cord),
      paint(placed(turned([0, 0, 0], [[-2.4, 4], [-1.6, 7], [1, 7.6], [2.6, 6.6], [3, 3]], 20), chain(move(x, y - 2, off(12, y, 9.6)), turn(0, -Math.PI / 2, 0))), silver),
      // Die beiden Bügel für die Ohren, weit genug auseinander, dass man zwei sieht.
      ...[-1, 1].flatMap((side) => [paint(hose([[13, 66, off(13, 66, 8)], [13 + side * 6, 60, off(13, 60, 8.6)], [13 + side * 7, 53, off(13, 53, 8.4)]], 1.7, 1.7, 8), silver), paint(ball([13 + side * 7, 51.4, off(13, 52, 8.4)], [2.5, 2.5, 2.5], 10, 7), cord)]),
    ];
  },
  schuerze: ({ accent }) => {
    const fabric = tone(...accent), width = (v: number) => (v < 0.58 ? 29.5 - 2 * v : 28.3 - 14.5 * clamp((v - 0.58) / 0.1, 0, 1) - 1.5 * v);
    return [
      paint(front(20, 76, width, (u, v) => 2.6 - 0.6 * u * u + (v < 0.3 ? 2 * (0.3 - v) : 0), { columns: 16, rows: 22, deep: 1 }), fabric, 50), ...pouch(fabric, 2),
      ...[-1, 1].map((side) => paint(hose([[side * 11.6, 75, torsoFront(12, 75) + 2.6], [side * 15, 84, 15], [side * 17, 91, 2], [side * 10, 92, -12]], 1.7, 1.7, 8), fabric)),
      paint(belt(50.4, 54.6, 1.4), fabric),
    ];
  },
  weste: () => {
    const bright: Tint = ["#ff7a2e", "#d2500f"], strip = (from: number, to: number) => paint(shell(from, to, () => 3.9, () => 0.17, 1, 36, 2), tone("#f7f9ff", "#b9c2de", -1), 60);
    return [paint(shell(31, 85, () => 3.2, (v) => 0.15 + 0.5 * v ** 3, 2), tone(...bright), 60), strip(40, 45.5), strip(54, 59.5), ...[-1, 1].map((side) => paint(tube([[side * 20, 60, torsoFront(20, 60) + 3.6], [side * 19, 72, torsoFront(19, 72) + 3.8], [side * 17, 82, 15]], [2.6, 2.6, 2.6], 8), tone("#f7f9ff", "#b9c2de", -1)))];
  },
  rucksack: ({ accent }) => {
    const canvas = tone(...accent), strap = (side: number) => paint(hose([[side * 15, 87, -12], [side * 20, 88, 4], [side * 20, 78, torsoFront(20, 78) + 3], [side * 22, 62, torsoFront(22, 62) + 2.4], [side * 29, 48, torsoFront(29, 48) + 2], [side * 37, 42, -4], [side * 30, 40, -24]], 3.4, 2.6, 9), tone(...darker(accent)));
    return [strap(-1), strap(1), paint(block([0, 60, -37], [29, 27, 13], 4), canvas), paint(block([0, 50, -50], [20, 12, 4], 4), tone(...darker(accent))), paint(tube([[-45, 30, -38], [0, 30, -38], [45, 30, -38]], [9, 9, 9], 16), tone("#4f8fe0", "#2f62ab")), ...[-26, 26].map((x) => paint(loop(18, (angle) => [x, 30 + Math.cos(angle) * 9.4, -38 + Math.sin(angle) * 9.4], 1.4, 6), leather))];
  },
  werkzeug: () => {
    const bag = (side: number) => paint(block([side * 30, 27, 17], [8, 8.4, 5.6], 4), leather);
    return [paint(belt(29, 36, 5), leather), paint(block([0, 32.5, 33], [5.4, 4.4, 1.6]), gold), bag(-1), bag(1), paint(pill([-31, 30, 20], [-32.4, 49, 23], 2.2, 2.2, 8), tone("#d9a25f", "#a8743a")), paint(block([-32.6, 50, 23], [7.4, 3.4, 3.4], 4), silver), paint(pill([29, 30, 20], [29.4, 45, 22], 2.8, 2.8, 10), tone("#f25538", "#c13219"))];
  },
  nummer: ({ trim }) => digits("10", 10.5, 48, flat(trim), 0.8),
  startnummer: () => [paint(front(43, 64, () => 16, 1.6, { columns: 8, rows: 4 }), white), ...digits("27", 7.6, 47.5, ink, 2), ...[[-13.6, 61.6], [13.6, 61.6], [-13.6, 45.4], [13.6, 45.4]].map(([x, y]) => paint(ball([x, y, torsoFront(x, y) + 2], [1.3, 1.3, 1], 8, 6), ink))],
  blumen: () => [[-18, 66, 1], [14, 72, 0.8], [-6, 50, 0.9], [22, 50, 1], [-27, 44, 0.9], [8, 37, 0.8]].flatMap(([x, y, size], index) => {
    const color = flat(index % 2 ? ["#ffe08a", "#e0b04a"] : ["#ffffff", "#d3e6f4"]), at = (a: number, r: number): V3 => { const [px, py] = [x + Math.cos(a) * r * size, y + Math.sin(a) * r * size]; return [px, py, torsoFront(px, py) + 0.3]; };
    return [...Array.from({ length: 5 }, (_, leaf) => paint(ball(at(leaf * 1.257 + index, 4.2), [2.9 * size, 2.9 * size, 0.8], 10, 6), color)), paint(ball(at(0, 0), [2 * size, 2 * size, 1.3], 10, 6), flat(["#f25538", "#c13219"]))];
  }),
  farbkleckse: () => ([[-20, 58, 4.4, "#f25538", "#c13219"], [14, 48, 5, "#ffcf45", "#dd9a1c"], [-10, 42, 3.4, "#57c9ae", "#2f9580"], [22, 64, 3.2, "#7a55d6", "#5232a3"], [3, 62, 2.6, "#4f8fe0", "#2f62ab"]] as const).flatMap(([x, y, r, base, dark]) => [[0, 0, 1], [r, r * 0.8, 0.42], [-r * 1.1, -r * 0.5, 0.36]].map(([dx, dy, size]) => paint(ball([x + dx, y + dy, torsoFront(x + dx, y + dy) + 0.2], [r * size, r * size * 0.9, 0.9], 12, 6), tone(base, dark, -1)))),
  // Der Gurt liegt über seiner linken Schulter: So hängt sie vorn richtig herum, mit dem Hals in seiner Linken.
  gitarre: () => [paint(hose([[19, 88, -6], [20, 86, 8], [12, 76, torsoFront(12, 76) + 2], [0, 62, torsoFront(0, 62) + 2.2], [-14, 49, torsoFront(14, 49) + 2.2], [-30, 38, torsoFront(30, 38) + 2], [-36, 34, -6]], 2.6, 2.6, 8), tone("#ffcf45", "#dd9a1c"))],
};

// --- Zum Anziehen ------------------------------------------------------------------------
export type Dress = {
  torso: Mesh;
  head: Mesh | null;
  /** Das Bündchen am Handgelenk. Bei kurzen Ärmeln ein Schweissband oder gar nichts. */
  cuff: Mesh | null;
  /** Die Farbe von Ärmel und Hosenbein an jeder Stelle. */
  sleeve: (step: number) => Tone;
  leg: (step: number) => Tone;
};

export function sew(outfit: Outfit): Dress {
  const { top, cloth, trim, legs, hat, accent, worn = [] } = outfit, short = top === "trikot" || worn.includes("blumen");
  const onHead = [...(hat ? [HATS[hat](accent, outfit)] : []), ...worn.flatMap((one) => ON_HEAD[one]?.(outfit) ?? [])];
  const ends = (count: number) => (step: number) => step / (count - 1);
  const [arm, shin] = [ends(SLEEVE.length), ends(TROUSER.length)];
  return {
    torso: join(...TOPS[top](outfit), ...worn.flatMap((one) => ON_BODY[one]?.(outfit) ?? [])),
    head: onHead.length > 0 ? join(...onHead) : null,
    cuff: short && !worn.includes("schweissband") ? null : paint(hoop([0, -1, 0], [6.4, 6.4], [2.7, 3.1], 0, 22), tone(...(top === "kittel" ? cloth : trim))),
    sleeve: (step) => (!short ? tone(...cloth) : arm(step) < 0.44 ? tone(...cloth) : arm(step) < 0.53 ? tone(...trim) : skin),
    leg: (step) => (top !== "trikot" ? tone(...legs) : shin(step) < 0.6 ? tone(...legs) : skin),
  };
}

/** Golden glänzt nur, was auch so aussehen soll. */
export const STARGOLD = tone(GOLD, "#e0a021");
