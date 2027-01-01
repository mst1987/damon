import { clamp } from "@/figur3d/mathe";
import { canvas } from "@/wohnung/bilder";
import { INK, RED } from "@/wohnung/bogen";
import { brush, chance, type P2 } from "@/wohnung/pinsel";

/**
 * Was Damon auf der Staffelei malt: Köln, Strich für Strich. Er braucht dafür
 * eine ganze Weile, erst die Flächen, dann die Tusche, zuletzt die Lichter. Wie
 * weit er ist, sagen allein die Sekunden; so lässt sich das Bild jederzeit
 * fortsetzen. Orte sind Anteile der Leinwand, von oben links.
 */
type Mark = { line: readonly P2[]; width: number; color: string; dry?: number };

const wash = (color: string, width: number, ...line: P2[]): Mark => ({ line, width, color, dry: 0.86 });
const fill = (color: string, width: number, ...line: P2[]): Mark => ({ line, width, color, dry: 1 });
const ink = (width: number, ...line: P2[]): Mark => ({ line, width: width * 0.78, color: INK, dry: 1 });
const many = <T,>(count: number, make: (n: number) => T): T[] => Array.from({ length: count }, (_, n) => make(n));
const WHITE = "#ffffff";

const sky = (colors: readonly string[], to: number): Mark[] => colors.map((color, n) => { const y = 0.06 + (n * (to - 0.06)) / colors.length, back = n % 2; return wash(color, 0.15, [back ? 0.97 : 0.03, y + 0.02], [0.5, y - 0.015], [back ? 0.03 : 0.97, y + 0.01]); });
const water = (colors: readonly string[], from: number): Mark[] => colors.map((color, n) => { const y = from + 0.05 + (n * (0.95 - from)) / colors.length, back = n % 2; return wash(color, 0.14, [back ? 0.97 : 0.03, y], [0.5, y - 0.012], [back ? 0.03 : 0.97, y + 0.008]); });
const glitter = (from: number, count: number, color = WHITE): Mark[] => many(count, (n) => { const x = 0.08 + 0.62 * chance(n * 3.7 + from), y = from + 0.05 + (0.9 - from) * (n / count), w = 0.1 + 0.16 * chance(n * 1.9); return { line: [[x, y], [x + w / 2, y + 0.008], [x + w, y]], width: 0.014, color, dry: 0.8 }; });
const birds = (...at: P2[]): Mark[] => at.map(([x, y]) => ink(0.011, [x - 0.035, y - 0.012], [x - 0.012, y - 0.02], [x, y], [x + 0.014, y - 0.02], [x + 0.036, y - 0.01]));
/** Ein D mit Hörnern: So unterschreibt er. */
const signature: Mark[] = [{ line: [[0.9, 0.915], [0.9, 0.955]], width: 0.012, color: RED, dry: 1 }, { line: [[0.9, 0.915], [0.935, 0.92], [0.938, 0.945], [0.9, 0.957]], width: 0.012, color: RED, dry: 1 }];

/** Ein Domturm: Fläche, dann Umriss, Stufen, Fenster, Kreuzblume. */
function spire(x: number, foot: number, top: number, half: number, blue: string): { wash: Mark[]; ink: Mark[] } {
  const waist = top + (foot - top) * 0.42;
  return {
    wash: [fill(blue, half * 1.7, [x, foot], [x, waist]), fill(blue, half * 1.5, [x, waist + 0.03], [x, (waist + top) / 2]), fill(blue, half * 0.7, [x, (waist + top) / 2 + 0.02], [x, top + 0.02])],
    ink: [
      ink(0.014, [x - half, foot], [x - half, waist], [x - half * 0.82, waist - 0.03], [x, top]), ink(0.014, [x, top], [x + half * 0.82, waist - 0.03], [x + half, waist], [x + half, foot]),
      ink(0.01, [x - half, waist], [x, waist + 0.008], [x + half, waist]), ink(0.008, [x - half * 0.5, waist - 0.09], [x + half * 0.5, waist - 0.09]), ink(0.008, [x - half, (waist + foot) / 2], [x + half, (waist + foot) / 2]),
      ...[-0.42, 0.42].map((side) => ink(0.009, [x + side * half, foot - 0.02], [x + side * half, waist + 0.06], [x + side * half * 0.6, waist + 0.035])), ink(0.01, [x - 0.018, top - 0.002], [x + 0.018, top - 0.002]), ink(0.008, [x, top + 0.01], [x, top - 0.028]),
    ],
  };
}

function cathedral(): Mark[] {
  const blue = "#3f74bd", left = spire(0.33, 0.68, 0.12, 0.068, blue), right = spire(0.5, 0.68, 0.12, 0.068, blue);
  return [
    ...sky(["#ffd98a", "#ffc46b", "#ffa877", "#ff9580"], 0.62), ...water(["#8fd0f5", "#58b3ef", "#3f9be0", "#58b3ef"], 0.7),
    ...left.wash, ...right.wash, fill(blue, 0.11, [0.56, 0.62], [0.9, 0.62]), fill(blue, 0.07, [0.58, 0.55], [0.88, 0.55]), fill("#2f5c9e", 0.05, [0.72, 0.56], [0.72, 0.4]),
    wash("#7fae6b", 0.06, [0.03, 0.69], [0.3, 0.675], [0.6, 0.69], [0.97, 0.68]), ...left.ink, ...right.ink,
    ink(0.013, [0.57, 0.52], [0.7, 0.505], [0.9, 0.52]), ink(0.013, [0.9, 0.52], [0.905, 0.67]), ...many(6, (n) => ink(0.009, [0.605 + n * 0.052, 0.655], [0.605 + n * 0.052, 0.585], [0.622 + n * 0.052, 0.565], [0.639 + n * 0.052, 0.585], [0.639 + n * 0.052, 0.655])),
    ink(0.011, [0.695, 0.505], [0.72, 0.36], [0.745, 0.505]), ink(0.008, [0.72, 0.37], [0.72, 0.335]), ...many(4, (n) => ink(0.008, [0.62 + n * 0.075, 0.515], [0.635 + n * 0.075, 0.475], [0.65 + n * 0.075, 0.515])),
    ink(0.02, [0.03, 0.705], [0.35, 0.695], [0.7, 0.705], [0.97, 0.7]), ...many(5, (n) => wash("#4f8f5a", 0.05, [0.05 + n * 0.05, 0.69], [0.07 + n * 0.05, 0.655])), ...glitter(0.72, 9), ...birds([0.72, 0.2], [0.82, 0.25], [0.16, 0.28]), ...signature,
  ];
}

function bridge(): Mark[] {
  const arch = (x: number, w: number, y: number, h: number, n = 9): P2[] => many(n, (i): P2 => [x + (w * i) / (n - 1), y - h * Math.sin((Math.PI * i) / (n - 1))]), steel = "#2f8f86", deck = 0.6, spans = [[0.02, 0.32], [0.34, 0.33], [0.67, 0.32]] as const;
  return [
    ...sky(["#b9d8f2", "#cfe0ee", "#ffd7c2", "#ffbfa6", "#ff9f8a"], 0.66), ...water(["#6fa9d8", "#4c86c0", "#3a6fae", "#4c86c0", "#6fa9d8"], 0.68),
    fill("#8e9cc4", 0.05, [0.13, 0.57], [0.13, 0.3]), fill("#8e9cc4", 0.05, [0.2, 0.57], [0.2, 0.3]), fill("#8e9cc4", 0.02, [0.13, 0.31], [0.13, 0.2]), fill("#8e9cc4", 0.02, [0.2, 0.31], [0.2, 0.2]), fill("#8e9cc4", 0.06, [0.24, 0.53], [0.36, 0.53]), wash("#e9b44c", 0.05, [0.72, 0.62], [0.97, 0.615]),
    ...spans.flatMap(([x, w]) => [fill(steel, 0.03, ...arch(x, w, deck, 0.25)), fill(steel, 0.02, ...arch(x + 0.02, w - 0.04, deck, 0.19))]), fill(steel, 0.045, [0.01, deck + 0.015], [0.5, deck + 0.01], [0.99, deck + 0.015]),
    ...spans.flatMap(([x, w]) => [ink(0.012, ...arch(x, w, deck, 0.265)), ink(0.009, ...arch(x + 0.02, w - 0.04, deck, 0.175)), ...many(7, (n) => { const t = (n + 1) / 8; return ink(0.007, [x + w * t, deck], [x + w * t, deck - 0.245 * Math.sin(Math.PI * t)]); })]),
    ink(0.014, [0.01, deck - 0.008], [0.5, deck - 0.012], [0.99, deck - 0.008]), ink(0.016, [0.01, deck + 0.04], [0.5, deck + 0.036], [0.99, deck + 0.04]),
    ...[0.335, 0.665].flatMap((x) => [fill("#c9a98a", 0.06, [x, deck + 0.04], [x, 0.76]), ink(0.011, [x - 0.032, deck + 0.04], [x - 0.036, 0.765], [x + 0.036, 0.765], [x + 0.032, deck + 0.04])]), ...glitter(0.74, 8, "#ffe0cf"), ...many(4, (n) => ink(0.007, [0.12 + n * 0.22, 0.83 + 0.03 * (n % 2)], [0.24 + n * 0.2, 0.835 + 0.03 * (n % 2)])), ...birds([0.55, 0.16], [0.64, 0.2], [0.84, 0.14]), ...signature,
  ];
}

function oldTown(): Mark[] {
  const houses = [["#ff8f6b", 0.3], ["#ffd166", 0.36], ["#7cc7f2", 0.28], ["#ff9fb2", 0.34], ["#8fdcc0", 0.3], ["#ffb36b", 0.37]] as const, base = 0.7, w = 0.105, x0 = 0.35;
  return [
    ...sky(["#8fd0f5", "#a9dcf7", "#c6e8f8", "#e6f3f2"], 0.62), ...water(["#6fc1b5", "#4aa6a0", "#3a8f94", "#4aa6a0"], 0.72),
    // Groß St. Martin: ein dicker Turm, vier schlanke daneben
    fill("#d9c3a3", 0.13, [0.18, base], [0.18, 0.4]), fill("#5b7fb0", 0.09, [0.18, 0.38], [0.18, 0.28]), fill("#5b7fb0", 0.035, [0.18, 0.29], [0.18, 0.16]), ...[0.09, 0.27].flatMap((x) => [fill("#d9c3a3", 0.04, [x, base], [x, 0.4]), fill("#5b7fb0", 0.028, [x, 0.4], [x, 0.3])]),
    ...houses.flatMap(([color, high], n) => { const x = x0 + w * (n + 0.5); return [fill(color, w * 0.98, [x, base], [x, base - high + 0.1]), fill(color, w * 0.5, [x, base - high + 0.12], [x, base - high + 0.05])]; }),
    ink(0.013, [0.115, base], [0.115, 0.39], [0.18, 0.13], [0.245, 0.39], [0.245, base]), ink(0.009, [0.115, 0.39], [0.245, 0.39]), ...[0.09, 0.27].map((x) => ink(0.01, [x - 0.022, base], [x - 0.022, 0.39], [x, 0.275], [x + 0.022, 0.39], [x + 0.022, base])), ...many(3, (n) => ink(0.008, [0.145 + n * 0.035, 0.52], [0.145 + n * 0.035, 0.45], [0.155 + n * 0.035, 0.435], [0.165 + n * 0.035, 0.45], [0.165 + n * 0.035, 0.52])),
    ...houses.flatMap(([, high], n) => { const l = x0 + w * n, r = l + w, t = base - high; return [ink(0.011, [l, base], [l, t + 0.09], [(l + r) / 2, t], [r, t + 0.09], [r, base]), ...[0, 1].map((row) => ink(0.02, [l + 0.03, t + 0.14 + row * 0.085], [l + 0.03, t + 0.175 + row * 0.085])), ...[0, 1].map((row) => ink(0.02, [r - 0.03, t + 0.14 + row * 0.085], [r - 0.03, t + 0.175 + row * 0.085]))]; }),
    ink(0.02, [0.02, base + 0.01], [0.5, base + 0.004], [0.98, base + 0.01]),
    // Ein Rheinschiff
    fill(WHITE, 0.05, [0.42, 0.815], [0.84, 0.815]), fill(RED, 0.018, [0.4, 0.845], [0.86, 0.845]), ink(0.011, [0.38, 0.81], [0.42, 0.855], [0.84, 0.855], [0.88, 0.8]), ink(0.009, [0.42, 0.79], [0.84, 0.79]), ...many(6, (n) => ink(0.014, [0.47 + n * 0.06, 0.812], [0.49 + n * 0.06, 0.812])), ...glitter(0.78, 7), ...birds([0.5, 0.14], [0.6, 0.19], [0.88, 0.17]), ...signature,
  ];
}

const PICTURES: readonly (readonly Mark[])[] = [cathedral(), bridge(), oldTown()];
export const PICTURE_COUNT = PICTURES.length;
/** Nach so vielen Strichen holt er neue Farbe. */
const DIP = 4;
const long = ({ line }: Mark) => line.slice(1).reduce((sum, [x, y], n) => sum + Math.hypot(x - line[n][0], y - line[n][1]), 0);
/** Flächen gehen in langen, ruhigen Zügen, Tusche in kurzen. */
const lasts = (mark: Mark) => 1.3 + long(mark) * (mark.width > 0.03 ? 3.4 : 4.6);
const gap = (n: number) => (n % DIP === DIP - 1 ? 5 : 1.5);
const DURATIONS = PICTURES.map((marks) => marks.reduce((sum, mark, n) => sum + lasts(mark) + gap(n), 0));
/** So viele Sekunden braucht er für dieses Bild. */
export const paintingTime = (picture: number) => DURATIONS[picture % PICTURE_COUNT];

const soft = (t: number) => t * t * (3 - 2 * t);
const along = (line: readonly P2[], t: number): P2 => {
  const n = Math.min(line.length - 2, Math.floor(t * (line.length - 1))), k = t * (line.length - 1) - n;
  return [line[n][0] + (line[n + 1][0] - line[n][0]) * k, line[n][1] + (line[n + 1][1] - line[n][1]) * k];
};

export type Progress = {
  picture: number; /** So viele Striche sind fertig. */ count: number; /** So weit ist der nächste. */ share: number;
  /** Wo der Pinsel ist, ob er aufliegt, und ob er gerade Farbe holt (0 bis 1). */
  u: number; v: number; on: number; dips: number; done: boolean;
};
/** Wie weit das Bild nach so vielen Sekunden ist. */
export function progressAt(picture: number, seconds: number): Progress {
  const marks = PICTURES[picture % PICTURE_COUNT];
  let t = Math.max(0, seconds);
  for (let n = 0; n < marks.length; n += 1) {
    const { line } = marks[n], full = lasts(marks[n]);
    if (t < full) { const k = soft(t / full), [u, v] = along(line, k); return { picture, count: n, share: k, u, v, on: clamp(Math.min(t / 0.18, (full - t) / 0.18), 0, 1), dips: 0, done: false }; }
    t -= full;
    const rest = gap(n);
    if (t < rest && n < marks.length - 1) {
      const a = line[line.length - 1], b = marks[n + 1].line[0], k = soft(t / rest);
      return { picture, count: n + 1, share: 0, u: a[0] + (b[0] - a[0]) * k, v: a[1] + (b[1] - a[1]) * k, on: 0, dips: rest > 2 ? Math.sin(Math.PI * clamp(t / rest, 0, 1)) ** 2 : 0, done: false };
    }
    t -= rest;
  }
  return { picture, count: marks.length, share: 0, u: 0.5, v: 0.6, on: 0, dips: 0, done: true };
}

/** Eine Leinwand, die sich merkt, was schon trocken ist: Nur der letzte Strich wird neu gezogen. */
export function createCanvasOf(width: number, height: number) {
  const sheet = canvas(width, height), dry = canvas(width, height);
  let picture = -1, count = -1, share = -1, version = 0;
  const pull = (c: CanvasRenderingContext2D, { line, width: wide, color, dry: until = 0.86 }: Mark, n: number, to: number) => {
    const round: P2[] = many(Math.max(8, line.length * 4), (i) => { const [x, y] = along(line, i / (Math.max(8, line.length * 4) - 1)); return [x * width, y * height]; });
    brush(c, round, { width: wide * width, color, seed: n + 3, until: to, dry: until });
  };
  return {
    sheet, get version() { return version; },
    show(now: Progress) {
      if (now.picture === picture && now.count === count && now.share === share) return;
      const marks = PICTURES[now.picture % PICTURE_COUNT], k = dry.getContext("2d")!, c = sheet.getContext("2d")!;
      if (now.picture !== picture || now.count < count) { k.fillStyle = "#fffdf6"; k.fillRect(0, 0, width, height); count = 0; }
      for (; count < now.count; count += 1) pull(k, marks[count], count, 1);
      picture = now.picture; share = now.share; version += 1;
      c.drawImage(dry, 0, 0);
      if (share > 0) pull(c, marks[count], count, share);
    },
  };
}
/** Wie die Bilder heissen. */
export const PICTURE_NAMES = ["der Dom", "die Hohenzollernbrücke", "die Altstadt"] as const;
