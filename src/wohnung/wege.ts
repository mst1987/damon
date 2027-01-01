import type { V3 } from "@/figur3d/mathe";
import { ROOM, ROOMS, SOLID, type RoomName } from "@/wohnung/moebel";

/**
 * Wie Damon durch die Wohnung findet. Ein Raster weiss, wo Wände und Möbel
 * stehen; darauf wird der kürzeste Weg gesucht, straff gezogen und an den Ecken
 * rund gemacht. So geht er durch die offene Seite der Zimmer statt durch die Wand.
 */
type P = readonly [x: number, z: number];
const CELL = 0.1, ORDER = Object.keys(ROOMS) as RoomName[], HALF = ROOM.half / 100;
const LEFT = Math.min(...ORDER.map((name) => ROOMS[name])) / 100 - HALF, RIGHT = Math.max(...ORDER.map((name) => ROOMS[name])) / 100 + HALF, BACK = ROOM.back / 100, FRONT = 1.3;
/** So viel Platz braucht er zu Möbeln, und zu Wänden, an denen sein Kopf streifen könnte. */
export const TO_THINGS = 0.4, TO_WALLS = 0.58;
type Box = readonly [l: number, r: number, b: number, f: number];
const grown = ([l, r, b, f]: Box, by: number): Box => [l - by, r + by, b - by, f + by];
const WALLS: readonly Box[] = [[LEFT - 1, RIGHT + 1, BACK - 1, BACK], [LEFT - 1, LEFT, BACK, FRONT], [RIGHT, RIGHT + 1, BACK, FRONT], ...ORDER.slice(0, -1).map((name): Box => [ROOMS[name] / 100 + HALF - 0.04, ROOMS[name] / 100 + HALF + 0.04, BACK, ROOM.front / 100])];
const THINGS: readonly Box[] = ORDER.flatMap((name) => SOLID[name].map(([l, r, b, f]): Box => [(l + ROOMS[name]) / 100, (r + ROOMS[name]) / 100, b / 100, f / 100]));
const inside = (boxes: readonly Box[], x: number, z: number) => boxes.some(([l, r, b, f]) => x > l && x < r && z > b && z < f);
const around = (slack: number) => [...WALLS.map((one) => grown(one, TO_WALLS - slack)), ...THINGS.map((one) => grown(one, TO_THINGS - slack))];
const WIDE = around(0), TIGHT = around(0.03);
/** Steht er hier im Weg, oder in der Wand? */
export const blocked = (x: number, z: number, tight = false) => z > FRONT || inside(tight ? TIGHT : WIDE, x, z);

const COLS = Math.round((RIGHT - LEFT) / CELL), ROWS = Math.round((FRONT - BACK) / CELL);
let free: Uint8Array | null = null;
const at = (n: number): P => [LEFT + ((n % COLS) + 0.5) * CELL, BACK + (Math.floor(n / COLS) + 0.5) * CELL];
/** Frei ist nur, wohin er von der offenen Seite aus auch kommt: Eine Lücke hinter dem Sessel ist kein Ziel, von dort führte kein Weg weiter. */
function grid(): Uint8Array {
  if (free) return free;
  const open = Uint8Array.from({ length: COLS * ROWS }, (_, n) => Number(!blocked(...at(n)))), reached = new Uint8Array(COLS * ROWS), queue = [(ROWS - 3) * COLS + Math.floor(COLS / 2)];
  reached[queue[0]] = 1;
  for (let n = queue.pop(); n !== undefined; n = queue.pop()) { const c = n % COLS; for (const m of [c > 0 ? n - 1 : -1, c < COLS - 1 ? n + 1 : -1, n - COLS, n + COLS]) if (m >= 0 && m < reached.length && open[m] && !reached[m]) { reached[m] = 1; queue.push(m); } }
  return (free = reached);
}
/** Das nächste freie Feld, das er ohne Umweg durch ein Möbel erreicht: Auch wer dicht am Tisch steht, kommt los. */
function nearest([x, z]: P): number {
  const open = grid(), c = Math.floor((x - LEFT) / CELL), r = Math.floor((z - BACK) / CELL); let best = -1, close = Infinity;
  for (let far = 0; far < 14 && best < 0; far += 1) for (let j = -far; j <= far; j += 1) for (let i = -far; i <= far; i += 1) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== far || c + i < 0 || c + i >= COLS || r + j < 0 || r + j >= ROWS) continue;
    const n = (r + j) * COLS + c + i, [px, pz] = at(n), d = Math.hypot(px - x, pz - z); if (open[n] && d < close) { best = n; close = d; }
  }
  return best;
}
/** Ist die Strecke frei? */
function clear(a: P, b: P, tight = false): boolean {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
  // Erst grob, dann genau: Meistens steht schon beim groben Hinsehen etwas im Weg.
  for (const stride of [6, 1]) for (let n = 0; n <= steps; n += stride) { const t = n / Math.max(1, steps); if (blocked(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, tight)) return false; }
  return true;
}
function search(from: number, to: number): number[] {
  const open = grid(), cost = new Float32Array(COLS * ROWS).fill(Infinity), before = new Int32Array(COLS * ROWS).fill(-1), done = new Uint8Array(COLS * ROWS), heap: [number, number][] = [[0, from]], [gx, gz] = [to % COLS, Math.floor(to / COLS)];
  const push = (one: [number, number]) => { let n = heap.push(one) - 1; while (n > 0) { const up = (n - 1) >> 1; if (heap[up][0] <= heap[n][0]) break; [heap[up], heap[n]] = [heap[n], heap[up]]; n = up; } };
  const pop = () => { const top = heap[0], end = heap.pop()!; if (heap.length) { heap[0] = end; for (let n = 0; ;) { const l = n * 2 + 1; if (l >= heap.length) break; const low = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l; if (heap[n][0] <= heap[low][0]) break; [heap[n], heap[low]] = [heap[low], heap[n]]; n = low; } } return top; };
  cost[from] = 0;
  while (heap.length) {
    const [, n] = pop(); if (done[n]) continue; done[n] = 1; if (n === to) break;
    const c = n % COLS, r = Math.floor(n / COLS);
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
      if ((!i && !j) || c + i < 0 || c + i >= COLS || r + j < 0 || r + j >= ROWS) continue;
      const m = n + j * COLS + i; if (!open[m] || (i && j && !(open[n + i] && open[n + j * COLS]))) continue;
      const way = cost[n] + (i && j ? 1.4142 : 1); if (way < cost[m]) { cost[m] = way; before[m] = n; push([way + Math.hypot(c + i - gx, r + j - gz), m]); }
    }
  }
  if (!done[to]) return [];
  const line = [to]; while (before[line[0]] >= 0) line.unshift(before[line[0]]);
  return line;
}

export type Way = { points: readonly P[]; /** Wie weit es bis zu jedem Punkt ist. */ marks: readonly number[]; long: number };
/** Der Weg von hier nach dort, mit runden Ecken. */
export function wayTo(from: V3, to: V3): Way {
  const a: P = [from[0], from[2]], b: P = [to[0], to[2]], [start, goal] = [nearest(a), nearest(b)];
  let line: P[] = [a, b];
  if (!clear(a, b) && start >= 0 && goal >= 0) {
    const cells = search(start, goal).map(at), rough: P[] = [a, ...(blocked(...a) ? [at(start)] : []), ...cells.slice(1, -1), ...(blocked(...b) ? [at(goal)] : []), b];
    // Straff ziehen: von jedem Punkt zum fernsten, den er geradeaus erreicht.
    line = [rough[0]];
    for (let n = 0; n < rough.length - 1;) { let far = n + 1; for (let m = rough.length - 1; m > n + 1; m -= 1) if (clear(rough[n], rough[m])) { far = m; break; } line.push(rough[far]); n = far; }
  }
  // Ecken rund machen, so weit Platz ist.
  const points: P[] = [line[0]];
  for (let n = 1; n < line.length - 1; n += 1) {
    const [p, q, r] = [line[n - 1], line[n], line[n + 1]], in1 = Math.hypot(q[0] - p[0], q[1] - p[1]), out = Math.hypot(r[0] - q[0], r[1] - q[1]);
    for (let size = Math.min(0.85, in1 * 0.5, out * 0.5); ; size *= 0.6) {
      if (size < 0.06) { points.push(q); break; }
      const u: P = [q[0] - ((q[0] - p[0]) / in1) * size, q[1] - ((q[1] - p[1]) / in1) * size], v: P = [q[0] + ((r[0] - q[0]) / out) * size, q[1] + ((r[1] - q[1]) / out) * size];
      const arc = Array.from({ length: 11 }, (_, k): P => { const t = k / 10, s = 1 - t; return [s * s * u[0] + 2 * s * t * q[0] + t * t * v[0], s * s * u[1] + 2 * s * t * q[1] + t * t * v[1]]; });
      if (arc.every(([x, z]) => !blocked(x, z, true))) { points.push(...arc); break; }
    }
  }
  points.push(line[line.length - 1]);
  const clean = points.filter((one, n) => n === 0 || Math.hypot(one[0] - points[n - 1][0], one[1] - points[n - 1][1]) > 1e-4), marks = [0];
  for (let n = 1; n < clean.length; n += 1) marks.push(marks[n - 1] + Math.hypot(clean[n][0] - clean[n - 1][0], clean[n][1] - clean[n - 1][1]));
  return { points: clean, marks, long: marks[marks.length - 1] };
}
/** Die Stelle nach `far` auf dem Weg, und wohin es dort geht. */
export function along({ points, marks, long }: Way, far: number): { x: number; z: number; heading: number } {
  if (points.length < 2) return { x: points[0][0], z: points[0][1], heading: 0 };
  const s = Math.min(long, Math.max(0, far)); let n = 1; while (n < marks.length - 1 && marks[n] < s) n += 1;
  const [a, b] = [points[n - 1], points[n]], t = (s - marks[n - 1]) / (marks[n] - marks[n - 1] || 1);
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
