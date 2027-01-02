/**
 * Tusche für Dinge aus dem Zimmer: Listen, Knöpfe und Uhren sollen aussehen,
 * als gehörten sie zur Einrichtung. Alles hier ist rein und gibt Text für ein
 * `<svg>` zurück; auf die Seite bringt es `components/ding.tsx`.
 *
 * Der Strich ist überall derselbe: zwei Umrisse von Hand, die nicht ganz
 * aufeinander liegen. So wird er ungleich dick, wie mit dem Pinsel. Dazu eine
 * Grundfarbe, ein harter Schatten, ein Glanzlicht. Keine Verläufe.
 *
 * Gewackelt wird nach Zahlen, nicht nach Zufall: Dieselbe Grösse und dieselbe
 * `seed` geben immer dasselbe Bild. Deshalb flackert nichts.
 */
export const INK = "#14131c";
export type Corner = readonly [x: number, y: number];

const px = (value: number) => value.toFixed(1);
const path = (points: readonly Corner[]) => "M" + points.map(([x, y]) => `${px(x)} ${px(y)}`).join("L");
/** Eine feste Zahl zwischen 0 und 1 zu jeder Zahl. */
export function chance(n: number): number { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
/** Dasselbe, aber weich von einem Wert zum nächsten: so zittert eine Hand. */
export function drift(x: number, seed = 0): number { const low = Math.floor(x), f = x - low, t = f * f * (3 - 2 * f); return chance(low + seed * 57.3) * (1 - t) + chance(low + 1 + seed * 57.3) * t; }
export const box = (left: number, top: number, right: number, bottom: number): Corner[] => [[left, top], [right, top], [right, bottom], [left, bottom]];

/** Ein geschlossener Umriss, wie von Hand gezogen. `wild` sagt, um wie viele Punkte er danebenliegen darf. */
export function outline(corners: readonly Corner[], seed = 1, wild = 0.9): string {
  const at = corners.map(([x, y], n): Corner => [x + (chance(seed * 3.7 + n * 2) - 0.5) * 2 * wild, y + (chance(seed * 3.7 + n * 2 + 1) - 0.5) * 2 * wild]);
  const points = at.flatMap((a, n) => {
    const b = at[(n + 1) % at.length], parts = Math.max(1, Math.min(14, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 30))), flat = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
    return Array.from({ length: parts }, (_, s): Corner => { const k = s / parts, off = (drift(s * 0.5 + n * 9, seed) - 0.5) * wild; return [a[0] + (b[0] - a[0]) * k + (flat ? 0 : off), a[1] + (b[1] - a[1]) * k + (flat ? off : 0)]; });
  });
  return path(points) + "Z";
}
/** Eine Fläche mit Kontur: die Grundform von allem. */
export const shape = (corners: readonly Corner[], fill: string, width = 3, seed = 1, wild = 0.9): string =>
  `<path d="${outline(corners, seed, wild)}" fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"/>` +
  `<path d="${outline(corners, seed + 31, wild * 1.5)}" fill="none" stroke="${INK}" stroke-width="${px(width * 0.55)}" stroke-linejoin="round"/>`;
/** Eine Fläche ohne Kontur: harter Schatten, Glanz, Schlagschatten. */
export const patch = (corners: readonly Corner[], fill: string, seed = 1): string => `<path d="${outline(corners, seed, 0.8)}" fill="${fill}"/>`;
/** Ein Strich: eine Fuge, eine Glanzkante. */
export function stroke(x0: number, y0: number, x1: number, y1: number, color: string, width = 2, seed = 1): string {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 34));
  const points = Array.from({ length: n + 1 }, (_, i): Corner => [x0 + ((x1 - x0) * i) / n + (chance(seed + i) - 0.5) * 1.1, y0 + ((y1 - y0) * i) / n + (chance(seed * 2 + i) - 0.5) * 1.6]);
  return `<path d="${path(points)}" fill="none" stroke="${color}" stroke-width="${px(width)}" stroke-linecap="round"/>`;
}
/** Eine Schraube, jede anders angezogen. */
export function screw(x: number, y: number, seed = 1): string {
  const turned = chance(seed) * 3, dx = Math.cos(turned) * 2.6, dy = Math.sin(turned) * 2.6;
  return `<circle cx="${px(x)}" cy="${px(y)}" r="4.3" fill="#8e99a8" stroke="${INK}" stroke-width="1.9"/><path d="M${px(x - dx)} ${px(y - dy)}L${px(x + dx)} ${px(y + dy)}" stroke="${INK}" stroke-width="1.7" stroke-linecap="round"/>`;
}
/** Maserung im Holz: `lines` Striche übereinander, jeder anders lang. */
export const grain = (left: number, top: number, right: number, bottom: number, color: string, seed = 1, lines = 3): string =>
  Array.from({ length: lines }, (_, n) => { const y = top + ((bottom - top) * (n + 0.5)) / lines; return stroke(left + chance(seed + n * 3) * (right - left) * 0.35, y, right - chance(seed + n * 5) * (right - left) * 0.4, y + (chance(seed + n) - 0.5) * 3, color, 1.3 + chance(seed + n * 7), seed + n * 11); }).join("");

/** Wie ein Ding gerade ist. `tone` ist seine Grundfarbe, `base` die dunklere darunter; wer sie weglässt, bekommt die eigenen des Dings. */
export type Look = { /** Gewählt, offen, gedrückt. */ on?: boolean; tone?: string; base?: string };
/** Zeichnet ein Ding in `w` mal `h` Punkten. Ein Zimmer kann eigene mitbringen, solange sie rein sind. */
export type Draw = (w: number, h: number, seed: number, look: Look) => string;

const bar = (x: number, from: number, to: number, color: string, width: number) => `<path d="M${px(x)} ${px(from)}V${px(Math.max(from, to))}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
/** Ein senkrechter Griff aus blankem Stahl. */
export const handle = (x: number, top: number, bottom: number): string => bar(x, top, bottom, INK, 11) + bar(x - 1, top, bottom - 1, "#aab4c1", 5.5) + bar(x - 2, top + 2, top + 2 + (bottom - top) * 0.34, "#f1f3f5", 1.8);

const DRAWN = {
  /** Ein Einschub aus dem Serverschrank: Stahlfront mit Ohren, Schrauben und Griff. Oben sieht man auf das Blech, weil man davorsteht. Oben gehen 11, an den Seiten 21 Punkte ab. */
  einschub: (w, h, s, { on, tone = on ? "#4d5b6d" : "#3a4553", base = on ? "#3f4b5b" : "#2e3743" }) => {
    const t = 11, e = 21, ear = e / 2 + 0.8;
    return patch(box(7, t + 5, w + 7, h + 6), "#0d1116", s) + shape([[12, 1.5], [w - 12, 1.5], [w - 1.5, t], [1.5, t]], "#6f7e91", 2.6, s + 1) + shape(box(1.5, t, w - 1.5, h - 1.5), tone, 3.2, s + 2)
      + patch([[3.5, h * 0.8], [w - 3.5, h * 0.74], [w - 3.5, h - 3.5], [3.5, h - 3.5]], base, s + 3) + stroke(e, t + 1, e, h - 2, INK, 2, s + 4) + stroke(w - e, t + 1, w - e, h - 2, INK, 2, s + 5)
      + screw(ear, t + 12, s) + screw(ear, h - 12, s + 1) + screw(w - ear, t + 12, s + 2) + screw(w - ear, h - 12, s + 3) + stroke(e + 9, t + 4.5, w * (w < 400 ? 0.25 : 0.3), t + 4.5, "#93a1b3", 2.2, s + 6) + handle(w - e - 12, t + 15, h - 13);
  },
  /** Ein Fach im Schrank: kleiner, ohne Griff. Unter 70 Punkten Breite ist es nur ein Blech. */
  fach: (w, h, s, { on, tone = on ? "#4d5b6d" : "#333d4a", base = on ? "#3f4b5b" : "#29323d" }) => w < 70 ? shape(box(1.5, 1.5, w - 1.5, h - 1.5), tone, on ? 3.4 : 2.6, s, 0.5)
    : shape(box(1.5, 1.5, w - 1.5, h - 1.5), tone, 2.8, s) + patch([[3, h * 0.82], [w - 3, h * 0.76], [w - 3, h - 3], [3, h - 3]], base, s + 3) + stroke(w - 18, 3, w - 18, h - 3, INK, 1.8, s + 5) + screw(w - 9.5, 12, s) + screw(w - 9.5, h - 12, s + 2) + stroke(8, 5, w * 0.5, 5, on ? "#9fadbf" : "#66758a", 1.9, s + 6),
  /** Ein Ausschnitt im Blech, in dem etwas steht. */
  loch: (w, h, s, { on, tone = on ? "#1b222c" : "#0b0f14" }) => shape(box(1.5, 1.5, w - 1.5, h - 1.5), tone, 2.4, s) + patch(box(3, 3, w - 3, 8), "#05070a", s + 1),
  /** Ein Schildchen mit Schlagschatten. */
  platte: (w, h, s, { tone = "#fffefb" }) => patch(box(4, 4, w + 3, h + 3), INK, s + 2) + shape(box(1.3, 1.3, w - 1.3, h - 1.3), tone, 2.6, s) + stroke(6, 4.8, w * 0.55, 4.8, "#ffffff", 1.7, s + 1),
  /** Der Rahmen, in dem die Einschübe stecken: oben 14, an den Seiten 11, unten 8 Punkte. */
  gestell: (w, h, s) => shape([[14, 1.5], [w - 14, 1.5], [w - 1.5, 14], [1.5, 14]], "#55647a", 2.8, s) + shape(box(1.5, 14, w - 1.5, h - 8), "#141a22", 3.2, s + 1) + shape(box(1.5, 14, 11, h - 8), "#2c3542", 2.4, s + 2) + shape(box(w - 11, 14, w - 1.5, h - 8), "#2c3542", 2.4, s + 3) + shape(box(14, h - 8, 48, h - 1), "#20262f", 2.2, s + 4) + shape(box(w - 48, h - 8, w - 14, h - 1), "#20262f", 2.2, s + 5),
  /** Ein Brett, auf dem etwas steht: oben die Fläche, vorn die Kante. Es geht über beide Ränder hinaus. */
  bank: (w, h, s, { tone = "#a9754a", base = "#7b5030" }) => shape(box(-6, 2, w + 6, h * 0.56), tone, 3, s) + grain(20, 5, w - 20, h * 0.5, "#865836", s, 3) + shape(box(-6, h * 0.56, w + 6, h + 6), base, 2.8, s + 1) + stroke(40, h * 0.56 + 4, w * 0.4, h * 0.56 + 4, "#c99462", 1.9, s + 2),
  /** Eine Tischplatte, auf die man von vorn hinabsieht. */
  tisch: (w, h, s, { tone = "#9a6a43", base = "#6b452a" }) => shape(box(-6, 2, w + 6, h - 11), tone, 3.2, s) + grain(10, 8, w - 10, h - 14, "#7d5133", s, 4) + shape(box(-6, h - 11, w + 6, h + 6), base, 2.6, s + 1),
  /** Eine mechanische Taste, von oben gesehen: Sockel (`base`), darauf die Kappe (`tone`). */
  taste: (w, h, s, { on, tone = on ? "#f5ad45" : "#efe7d5", base = on ? "#bd7a20" : "#b8ab90" }) => patch(box(5, 9, w + 4, h + 3), "#4a2f1d", s + 3) + shape([[3, 7], [w - 3, 7], [w - 1.5, h - 1.5], [1.5, h - 1.5]], base, 3, s) + shape([[7, 1.5], [w - 7, 1.5], [w - 5.5, h - 11], [5.5, h - 11]], tone, 2.4, s + 1) + stroke(12, 5, w * 0.5, 5, "#ffffff", 1.8, s + 2),
  /** Eine Wanduhr im Holzrahmen. Sie hängt über Augenhöhe, darum sieht man ihre Unterseite: Unten gehen 10 Punkte ab, der Rahmen ist 13 breit. */
  uhr: (w, h, s, { tone = "#a06d45", base = "#5a3923" }) => patch(box(9, 13, w + 11, h + 12), "#1a212a", s + 5) + shape([[1.5, h - 10], [w - 1.5, h - 10], [w - 9, h - 1], [9, h - 1]], base, 2.8, s + 1) + shape(box(1.5, 1.5, w - 1.5, h - 10), tone, 3.4, s) + grain(8, 3, w - 8, 12, "#7c5132", s + 3, 2) + grain(8, h - 21, w - 8, h - 11, "#7c5132", s + 9, 2) + stroke(10, 4.6, w * 0.42, 4.6, "#d3a172", 2, s + 2) + shape(box(13, 13, w - 13, h - 22), "#0d1218", 3, s + 4) + patch([[w - 74, 16], [w - 50, 16], [w - 78, h - 25], [w - 102, h - 25]], "#171e27", s + 6),
} satisfies Record<string, Draw>;
export type ThingName = keyof typeof DRAWN;
/** Was schon gezeichnet ist und jedes Zimmer nehmen kann. */
export const THINGS: Readonly<Record<ThingName, Draw>> = DRAWN;

/** Ein Ding als Inhalt für ein `<svg>`. Was keine Fläche hat, wird nicht gezeichnet. */
export const drawThing = (of: ThingName | Draw, w: number, h: number, seed = 3, look: Look = {}): string => (w > 0 && h > 0 ? (typeof of === "function" ? of : THINGS[of])(w, h, seed, look) : "");
