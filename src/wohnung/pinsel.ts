import { clamp, ease } from "@/figur3d/mathe";

/**
 * Ein Pinsel aus Borsten. Er drückt auf, schwillt an, läuft trocken und reisst
 * am Ende in einzelne Haare auf. Alles, was in Tusche gemalt ist, kommt hierher:
 * Zettel, Kalender, Ringe, das Durchstreichen und Damons Bild auf der Staffelei.
 */
export type P2 = readonly [number, number];

/** Zufall, der für dieselbe Zahl immer gleich ausfällt. */
export const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Weicher Zufall entlang einer Linie. */
export const drift = (x: number, seed = 0) => {
  const low = Math.floor(x), f = x - low, t = f * f * (3 - 2 * f);
  return chance(low + seed * 57.3) * (1 - t) + chance(low + 1 + seed * 57.3) * t;
};

export type Stroke = {
  width: number; color: string; seed?: number;
  /** Bis wohin er gezogen ist, von 0 bis 1. */
  until?: number;
  /** Ab wo er austrocknet; 1 heisst: Er bleibt nass bis zum Schluss. */
  dry?: number;
  /** Wie stark er aufdrückt, entlang des Strichs. */
  press?: (t: number) => number;
  alpha?: number;
};

/** Gleichmässig verteilte Punkte auf einem Linienzug. */
function spread(line: readonly P2[], step: number): { points: P2[]; long: number } {
  const way = [0];
  for (let i = 1; i < line.length; i += 1) way.push(way[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const long = way[way.length - 1], count = clamp(Math.round(long / step), 2, 900), points: P2[] = [];
  for (let n = 0, i = 1; n <= count; n += 1) {
    const goal = (long * n) / count;
    while (i < way.length - 1 && way[i] < goal) i += 1;
    const t = (goal - way[i - 1]) / (way[i] - way[i - 1] || 1), a = line[i - 1], b = line[i];
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { points, long };
}

export function brush(c: CanvasRenderingContext2D, line: readonly P2[], { width, color, seed = 1, until = 1, dry = 0.55, press = () => 1, alpha = 1 }: Stroke) {
  if (until <= 0.002 || line.length < 2) return;
  const { points, long } = spread(line, Math.max(1.2, width * 0.16)), n = points.length - 1, half = width / 2, wet = dry >= 1;
  const across = points.map((_, i): P2 => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  // Der Ansatz ist rund, das Ende läuft spitz aus.
  const wide = points.map((_, i) => {
    const t = i / n, head = Math.sqrt(1 - (1 - clamp((t * long) / (width * 0.62), 0, 1)) ** 2);
    return half * (0.06 + 0.94 * head) * press(t) * (0.9 + 0.2 * drift((t * long) / (width * 1.7), seed));
  });
  c.save();
  c.globalAlpha *= alpha; c.strokeStyle = c.fillStyle = color; c.lineCap = "round"; c.lineJoin = "round";

  // Der nasse Kern.
  const core = Math.floor(n * Math.min(until, wet ? 1 : dry * 0.86));
  if (core > 1) {
    const rim = (i: number, side: 1 | -1, salt: number) => {
      const r = wide[i] * (0.86 + 0.1 * chance(i * salt + seed)) * (wet ? 1 : 1 - 0.75 * ease(i / n, dry * 0.45, dry * 0.86)) * side;
      c.lineTo(points[i][0] + across[i][0] * r, points[i][1] + across[i][1] * r);
    };
    c.beginPath();
    for (let i = 0; i <= core; i += 1) rim(i, 1, 1.7);
    for (let i = core; i >= 0; i -= 1) rim(i, -1, 2.3);
    c.closePath(); c.fill();
  }

  // Die Borsten: jede hat ihren eigenen Anfang und ihr eigenes Ende.
  const hairs = Math.round(clamp(width * 1.15, 9, 76));
  for (let hair = 0; hair < hairs; hair += 1) {
    const place = (hair / (hairs - 1)) * 2 - 1, r = chance(hair * 3.1 + seed * 11);
    const from = ((0.35 + 0.5 * r) * half * Math.abs(place) ** 1.5) / long, to = Math.min(until, wet ? 1 : 1 - (1 - dry) * (0.85 * r ** 1.5 + 0.12 * place * place));
    if (to <= from) continue;
    c.lineWidth = Math.max(0.5, (width / hairs) * (0.8 + 1.1 * chance(hair + seed * 5)));
    c.beginPath();
    let lifted = true;
    for (let i = Math.ceil(from * n), last = Math.floor(to * n); i <= last; i += 1) {
      const t = i / n, thin = wet ? 0 : ease(t, dry * 0.6, 1) * 0.86;
      if (thin > 0 && drift((t * long) / (width * 0.5) + hair * 7.7, seed + hair) < thin * (0.55 + 0.6 * r)) { lifted = true; continue; }
      const o = place * wide[i] + (drift((t * long) / 23, hair + seed) - 0.5) * 1.2, x = points[i][0] + across[i][0] * o, y = points[i][1] + across[i][1] * o;
      if (lifted) c.moveTo(x, y); else c.lineTo(x, y);
      lifted = false;
    }
    c.stroke();
  }
  c.restore();
}

/** Ein offener Ring, in einem Zug gemalt. */
export function loop(x: number, y: number, rx: number, ry = rx, start = -2.2, sweep = 5.9): P2[] {
  return Array.from({ length: 90 }, (_, i): P2 => {
    const t = i / 89, a = start + sweep * t, k = 1 + 0.035 * Math.sin(a * 2 + 1) - 0.05 * t;
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  });
}

/** Eine weiche Linie durch diese Punkte. */
export function smooth(line: readonly P2[], parts = 9): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < line.length - 1; i += 1) {
    const [a, b, c, d] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]];
    for (let s = 0; s < parts; s += 1) { const t = s / parts, at = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); out.push([at(0), at(1)]); }
  }
  return [...out, line[line.length - 1]];
}
/** Derselbe Strich als Umriss, für Zeichen aus Pfaden: Er setzt an, schwillt an und läuft schmal aus. */
export function outline(width: number, line: readonly P2[], seed: number): string {
  const n1 = (n: number) => n.toFixed(2);
  const points = smooth(line), last = points.length - 1, left: string[] = [], right: string[] = [];
  const half = points.map((_, i) => { const t = i / last; return (width / 2) * (0.8 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.3))) * (t > 0.72 ? 1 - ((t - 0.72) / 0.28) * 0.42 : 1) * (0.93 + 0.14 * drift(t * 5, seed)); });
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(last, i + 1)], l = Math.hypot(bx - ax, by - ay) || 1, [p, q] = [-(by - ay) / l, (bx - ax) / l];
    left.push(`${n1(x + p * half[i])} ${n1(y + q * half[i])}`); right.unshift(`${n1(x - p * half[i])} ${n1(y - q * half[i])}`);
  });
  const end = (r: number, to: string) => `A${n1(r)} ${n1(r)} 0 0 0 ${to}`;
  return `M${left.join("L")}${end(half[last], right[0])}L${right.slice(1).join("L")}${end(half[0], left[0])}Z`;
}
/** Ein Bogen aus dreizehn Punkten. */
export const arc = (x: number, y: number, rx: number, ry: number, from: number, sweep: number): P2[] => Array.from({ length: 13 }, (_, i): P2 => { const a = from + (sweep * i) / 12; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });

/** Büttenpapier: feines Korn, Wolken und ein paar lange Fasern. Zum Darüberlegen (multiplizieren). */
export function paper(width: number, height: number, force = 1): HTMLCanvasElement {
  const sheet = document.createElement("canvas"); sheet.width = width; sheet.height = height;
  const c = sheet.getContext("2d")!, picture = c.createImageData(width, height), { data } = picture;
  const cloud = (x: number, y: number, salt: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (p: number, q: number) => chance(p * 1.37 + q * 91.7 + salt);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  for (let y = 0, o = 0; y < height; y += 1) for (let x = 0; x < width; x += 1, o += 4) {
    const v = 1 - force * (0.045 * chance(x * 0.731 + y * 57.17) + 0.04 * cloud(x / 3.1, y / 2.3, 3) + 0.02 * cloud(x / 128, y / 128, 8));
    data[o] = 255 * v; data[o + 1] = 253 * v; data[o + 2] = 247 * v; data[o + 3] = 255;
  }
  c.putImageData(picture, 0, 0);
  c.lineCap = "round";
  for (let i = 0, count = (width * height) / 5200; i < count; i += 1) {
    const x = chance(i * 3.3) * width, y = chance(i * 5.9 + 2) * height, a = chance(i * 7.1) * 6.28, l = 5 + 26 * chance(i * 1.9) ** 3;
    c.strokeStyle = chance(i * 9.2) > 0.45 ? `rgba(255,255,255,${0.5 * force})` : `rgba(120,86,40,${0.16 * force})`; c.lineWidth = 0.5 + 0.7 * chance(i * 4.4);
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 4 * (chance(i) - 0.5), y + Math.sin(a) * l * 0.5 + 4 * (chance(i + 3) - 0.5), x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  return sheet;
}
