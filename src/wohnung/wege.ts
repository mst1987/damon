import type { V3 } from "@/figur3d/mathe";
import { boxFromRoom, climbs, footsOf, HOUSE, hullOf, RISE, standOf, wallsOf, type House, type Rect } from "@/wohnung/lageplan";
import { SOLID } from "@/wohnung/moebel";

/**
 * Wie Damon durch die Wohnung findet. Je Etage weiss ein Raster, wo Wände und
 * Möbel stehen; darauf wird der kürzeste Weg gesucht, straff gezogen und an den
 * Ecken rund gemacht. Wände und Durchgänge kommen aus dem Hausplan, ebenso die
 * Treppe: Steht oben ein Zimmer, findet er auch dorthin.
 */
type P = readonly [x: number, z: number];
const CELL = 0.1;
/** So viel Platz braucht er zu Möbeln, zu Wänden, an denen sein Kopf streifen könnte, und zu den Kanten eines Durchgangs. */
export const TO_THINGS = 0.4, TO_WALLS = 0.58, TO_EDGES = 0.46;
const grown = ([l, r, b, f]: Rect, aside: number, ahead = aside): Rect => [l - aside, r + aside, b - ahead, f + ahead];

/** `points` haben einen dritten Wert, die Höhe, und einen vierten, die Etage. Unterwegs auf der Treppe steigt er. */
export type Way = { points: readonly (readonly [x: number, z: number, y: number, storey: number])[]; /** Wie weit es bis zu jedem Punkt ist. */ marks: readonly number[]; long: number };

/** Eine Etage: was frei ist, und der kürzeste Weg darauf. */
class Level {
  private readonly wide: readonly Rect[]; private readonly tight: readonly Rect[];
  private readonly left: number; private readonly back: number; private readonly cols: number; private readonly rows: number; private open: Uint8Array | null = null;
  constructor(readonly rect: Rect, walls: readonly { foot: Rect; across: boolean }[], things: readonly Rect[]) {
    const around = (slack: number) => [...walls.map(({ foot, across }) => (across ? grown(foot, TO_EDGES - slack, TO_WALLS - slack) : grown(foot, TO_WALLS - slack, TO_EDGES - slack))), ...things.map((one) => grown(one, TO_THINGS - slack))];
    this.wide = around(0); this.tight = around(0.03); [this.left, , this.back] = rect; this.cols = Math.round((rect[1] - rect[0]) / CELL); this.rows = Math.round((rect[3] - rect[2]) / CELL);
  }
  /** Steht er hier im Weg, in der Wand oder draussen? */
  blocked(x: number, z: number, tight = false): boolean { const [l, r, b, f] = this.rect; return x < l || x > r || z < b || z > f || (tight ? this.tight : this.wide).some(([a, c, d, e]) => x > a && x < c && z > d && z < e); }
  private at(n: number): P { return [this.left + ((n % this.cols) + 0.5) * CELL, this.back + (Math.floor(n / this.cols) + 0.5) * CELL]; }
  /** Frei ist nur, was mit dem grössten Stück zusammenhängt: Eine Lücke hinter dem Sessel ist kein Ziel, von dort führte kein Weg weiter. */
  private get free(): Uint8Array {
    if (this.open) return this.open;
    const { cols, rows } = this, part = new Int32Array(cols * rows), sizes = [0], queue: number[] = [];
    for (let n = 0; n < part.length; n += 1) part[n] = this.blocked(...this.at(n)) ? -1 : 0;
    for (let from = 0; from < part.length; from += 1) {
      if (part[from] !== 0) continue; const name = sizes.length; let size = 0; part[from] = name; queue.push(from);
      for (let n = queue.pop(); n !== undefined; n = queue.pop()) { size += 1; const c = n % cols; for (const m of [c > 0 ? n - 1 : -1, c < cols - 1 ? n + 1 : -1, n - cols, n + cols]) if (m >= 0 && m < part.length && part[m] === 0) { part[m] = name; queue.push(m); } }
      sizes.push(size);
    }
    const best = sizes.indexOf(Math.max(...sizes)); return (this.open = Uint8Array.from(part, (name) => Number(name === best && name > 0)));
  }
  /** Das nächste freie Feld, das er ohne Umweg durch ein Möbel erreicht: Auch wer dicht am Tisch steht, kommt los. */
  private nearest([x, z]: P): number {
    const { free, cols, rows } = this, c = Math.floor((x - this.left) / CELL), r = Math.floor((z - this.back) / CELL); let best = -1, close = Infinity;
    for (let far = 0; far < 14 && best < 0; far += 1) for (let j = -far; j <= far; j += 1) for (let i = -far; i <= far; i += 1) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== far || c + i < 0 || c + i >= cols || r + j < 0 || r + j >= rows) continue;
      const n = (r + j) * cols + c + i, [px, pz] = this.at(n), d = Math.hypot(px - x, pz - z); if (free[n] && d < close) { best = n; close = d; }
    }
    return best;
  }
  /** Der nächste Punkt, auf dem er stehen kann. */
  standing(at: P): P | null { if (!this.blocked(...at)) return at; const n = this.nearest(at); return n < 0 ? null : this.at(n); }
  /** Ist die Strecke frei? */
  private clear(a: P, b: P, tight = false): boolean {
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
    // Erst grob, dann genau: Meistens steht schon beim groben Hinsehen etwas im Weg.
    for (const stride of [6, 1]) for (let n = 0; n <= steps; n += stride) { const t = n / Math.max(1, steps); if (this.blocked(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, tight)) return false; }
    return true;
  }
  private search(from: number, to: number): number[] {
    const { free, cols, rows } = this, cost = new Float32Array(cols * rows).fill(Infinity), before = new Int32Array(cols * rows).fill(-1), done = new Uint8Array(cols * rows), heap: [number, number][] = [[0, from]], [gx, gz] = [to % cols, Math.floor(to / cols)];
    const push = (one: [number, number]) => { let n = heap.push(one) - 1; while (n > 0) { const up = (n - 1) >> 1; if (heap[up][0] <= heap[n][0]) break; [heap[up], heap[n]] = [heap[n], heap[up]]; n = up; } };
    const pop = () => { const top = heap[0], end = heap.pop()!; if (heap.length) { heap[0] = end; for (let n = 0; ;) { const l = n * 2 + 1; if (l >= heap.length) break; const low = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l; if (heap[n][0] <= heap[low][0]) break; [heap[n], heap[low]] = [heap[low], heap[n]]; n = low; } } return top; };
    cost[from] = 0;
    while (heap.length) {
      const [, n] = pop(); if (done[n]) continue; done[n] = 1; if (n === to) break;
      const c = n % cols, r = Math.floor(n / cols);
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
        if ((!i && !j) || c + i < 0 || c + i >= cols || r + j < 0 || r + j >= rows) continue;
        const m = n + j * cols + i; if (!free[m] || (i && j && !(free[n + i] && free[n + j * cols]))) continue;
        const way = cost[n] + (i && j ? 1.4142 : 1); if (way < cost[m]) { cost[m] = way; before[m] = n; push([way + Math.hypot(c + i - gx, r + j - gz), m]); }
      }
    }
    if (!done[to]) return [];
    const line = [to]; while (before[line[0]] >= 0) line.unshift(before[line[0]]);
    return line;
  }
  /** Der Weg von hier nach dort, mit runden Ecken. */
  walk(a: P, b: P): P[] {
    const [start, goal] = [this.nearest(a), this.nearest(b)]; let line: P[] = [a, b];
    if (!this.clear(a, b) && start >= 0 && goal >= 0) {
      const cells = this.search(start, goal).map((n) => this.at(n)), rough: P[] = [a, ...(this.blocked(...a) ? [this.at(start)] : []), ...cells.slice(1, -1), ...(this.blocked(...b) ? [this.at(goal)] : []), b];
      // Straff ziehen: von jedem Punkt zum fernsten, den er geradeaus erreicht.
      line = [rough[0]];
      for (let n = 0; n < rough.length - 1;) { let far = n + 1; for (let m = rough.length - 1; m > n + 1; m -= 1) if (this.clear(rough[n], rough[m])) { far = m; break; } line.push(rough[far]); n = far; }
    }
    // Ecken rund machen, so weit Platz ist.
    const points: P[] = [line[0]];
    for (let n = 1; n < line.length - 1; n += 1) {
      const [p, q, r] = [line[n - 1], line[n], line[n + 1]], in1 = Math.hypot(q[0] - p[0], q[1] - p[1]), out = Math.hypot(r[0] - q[0], r[1] - q[1]);
      for (let size = Math.min(0.85, in1 * 0.5, out * 0.5); ; size *= 0.6) {
        if (size < 0.06) { points.push(q); break; }
        const u: P = [q[0] - ((q[0] - p[0]) / in1) * size, q[1] - ((q[1] - p[1]) / in1) * size], v: P = [q[0] + ((r[0] - q[0]) / out) * size, q[1] + ((r[1] - q[1]) / out) * size];
        const arc = Array.from({ length: 11 }, (_, k): P => { const t = k / 10, s = 1 - t; return [s * s * u[0] + 2 * s * t * q[0] + t * t * v[0], s * s * u[1] + 2 * s * t * q[1] + t * t * v[1]]; });
        if (arc.every(([x, z]) => !this.blocked(x, z, true))) { points.push(...arc); break; }
      }
    }
    return [...points, line[line.length - 1]];
  }
}

/** So weit vor der untersten und hinter der obersten Stufe setzt er den Fuss auf. */
const STEP = 0.5;
export class Ways {
  private readonly levels = new Map<number, Level>();
  /** `solid`: worum er in einem Zimmer herumgehen muss, im Zimmer gemessen wie in `SOLID`. */
  constructor(private readonly house: House = HOUSE, solid: Readonly<Record<string, readonly (readonly [number, number, number, number])[]>> = SOLID) {
    const walls = wallsOf(house), stairs = climbs(house) ? [house.stairs!.rect] : [];
    for (const storey of new Set(house.rooms.map((one) => one.storey))) {
      const own = house.rooms.filter((one) => one.storey === storey);
      this.levels.set(storey, new Level(hullOf(storey, house), walls.filter(({ room }) => room.storey === storey).flatMap((wall) => footsOf(wall).map((foot) => ({ foot, across: wall.dir === "N" || wall.dir === "S" }))), [...own.flatMap((room) => (solid[room.name] ?? []).map((box): Rect => boxFromRoom(room.name, box, standOf(room)))), ...stairs]));
    }
  }
  /** Steht er hier im Weg, oder in der Wand? */
  blocked(x: number, z: number, storey = 0, tight = false): boolean { return this.levels.get(storey)?.blocked(x, z, tight) ?? true; }
  /** Wo er stehen kann, wenn man hierhin tippt. */
  standing(x: number, z: number, storey = 0): P | null { return this.levels.get(storey)?.standing([x, z]) ?? null; }
  to(from: V3, to: V3, start = 0, goal = 0): Way {
    const points: (readonly [number, number, number, number])[] = [], put = (storey: number, a: P, b: P) => void points.push(...(this.levels.get(storey)?.walk(a, b) ?? [a, b]).map(([x, z]) => [x, z, 0, storey] as const)); let at: P = [from[0], from[2]];
    if (start !== goal && climbs(this.house)) {
      const { rect: [x0, x1, z0, z1], foot } = this.house.stairs!, x = (x0 + x1) / 2, [low, high, out] = foot === "S" ? [z1, z0, 1] : [z0, z1, -1], up = goal > start ? 1 : -1;
      for (let storey = start; storey !== goal; storey += up) {
        const [near, far] = up > 0 ? [low, high] : [high, low], side = up > 0 ? out : -out, middle = (near + far) / 2; put(storey, at, [x, near + side * STEP]);
        points.push([x, near, 0, storey], [x, middle, (up * RISE) / 2, storey], [x, middle, (-up * RISE) / 2, storey + up], [x, far, 0, storey + up]); at = [x, far - side * STEP];
      }
    }
    put(goal, at, [to[0], to[2]]);
    const clean = points.filter((one, n) => n === 0 || one[3] !== points[n - 1][3] || Math.hypot(one[0] - points[n - 1][0], one[1] - points[n - 1][1]) > 1e-4), marks = [0];
    for (let n = 1; n < clean.length; n += 1) marks.push(marks[n - 1] + Math.hypot(clean[n][0] - clean[n - 1][0], clean[n][1] - clean[n - 1][1]));
    return { points: clean, marks, long: marks[marks.length - 1] };
  }
}
let home: Ways | null = null;
/** Die Wege dieser Wohnung. Das Raster entsteht beim ersten Weg. */
export const ways = () => (home ??= new Ways());
export const wayTo = (from: V3, to: V3, start = 0, goal = 0): Way => ways().to(from, to, start, goal);
export const blocked = (x: number, z: number, storey = 0) => ways().blocked(x, z, storey);
/** Die Stelle nach `far` auf dem Weg, wohin es dort geht, wie hoch er ist und auf welcher Etage. */
export function along({ points, marks, long }: Way, far: number): { x: number; z: number; heading: number; y: number; storey: number } {
  if (points.length < 2) return { x: points[0][0], z: points[0][1], heading: 0, y: points[0][2], storey: points[0][3] };
  const s = Math.min(long, Math.max(0, far)); let n = 1; while (n < marks.length - 1 && (marks[n] < s || marks[n] === marks[n - 1])) n += 1;
  const [a, b] = [points[n - 1], points[n]], t = (s - marks[n - 1]) / (marks[n] - marks[n - 1] || 1);
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, heading: Math.atan2(b[0] - a[0], b[1] - a[1]), y: a[2] + (b[2] - a[2]) * t, storey: a[3] };
}
