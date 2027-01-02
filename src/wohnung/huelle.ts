import { join, pill, rgb, STRIDE, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import { INK, settled, slab, stroke, toWorld } from "@/wohnung/bauen";
import { paint } from "@/wohnung/farbe";
import { climbs, floorsOf, HIGH as TALL, hullOf, isPassage, type Dir, type Hole, type House, type Pane, type Rect, type Room, type Wall } from "@/wohnung/lageplan";

/**
 * Die Hülle der Wohnung, ganz aus dem Hausplan gebaut: Wände mit Fenstern und
 * Durchgängen, Decken, Sockel, Balkon und Treppe. Jede Wand gibt es dreimal,
 * ganz, halbhoch und fast weg. Von oben entscheidet der Blick (`oben.ts`),
 * welche man sieht. Der Länge nach wird in Metern gerechnet, gebaut wird in
 * Einheiten der Figur.
 */
export const HIGH = TALL * 100, HALF = 112, LOW = 11;
const THICK = 6, OUT = 15;
const flat = (one: Tone): Tone => ({ ...one, gloss: -1 }), dyed = ([light, dark]: readonly [string, string]) => tone(light, dark);
const CAP = tone("#f6efe4", "#cfc3b6"), SKIN = tone("#efe5d6", "#cdbfae"), LINING = tone("#fffaf0", "#dfd2bf"), LEAF = tone("#f4ead9", "#d8c8b0"), DOOR = tone("#4f7f63", "#345a45"), STEEL = tone("#dfe7ec", "#a9b8c4"), COAL = tone("#2f3244", "#1d1f2c"), OAK = tone("#e3b27a", "#bd8650"), DECK = tone("#dccfbf", "#b3a596");
/** Ein Strich mit wenigen Ecken, für lange Kanten. */
const line = (a: V3, b: V3, r = 1.5): Mesh => paint(tube([a, b], [r, r], 4), INK);

/** In welche Richtung eine Seite gedreht ist, und wo ihr Anfang liegt. Von dort läuft `u` nach rechts, wenn man sie von innen ansieht. */
const PLACE: Record<Dir, (r: Rect) => { x: number; z: number; yaw: number; u: (w: number) => number }> = {
  N: ([x0, , z0]) => ({ x: x0, z: z0, yaw: 0, u: (w) => (w - x0) * 100 }), E: ([, x1, z0]) => ({ x: x1, z: z0, yaw: -Math.PI / 2, u: (w) => (w - z0) * 100 }),
  S: ([, x1, , z1]) => ({ x: x1, z: z1, yaw: Math.PI, u: (w) => (x1 - w) * 100 }), W: ([x0, , , z1]) => ({ x: x0, z: z1, yaw: Math.PI / 2, u: (w) => (z1 - w) * 100 }),
};
type Cut = Hole & { l: number; r: number };
/** Eine Wand bis zur Höhe `h`, von innen gebaut: `u` nach rechts, +z ins Zimmer. `ends`: ob sie links und rechts frei endet. */
function wallAt(from: number, to: number, cuts: readonly Cut[], h: number, color: Tone, frame: Tone, outer: boolean, ends: readonly [boolean, boolean]): Mesh[] {
  const list: Mesh[] = [], back = outer ? -OUT : 0; let at = from;
  const solid = (l: number, r: number, b: number, t: number) => { if (r - l < 0.5 || t - b < 0.5) return; list.push(paint(slab(l, r, b, t, 0, THICK), flat(color))); if (outer) list.push(paint(slab(l, r, b - (b === 0 ? 2 : 0), t, back, 0), flat(SKIN))); };
  const top = (l: number, r: number) => { if (r - l < 0.5) return; list.push(paint(slab(l, r, h, h + 3.4, back, THICK), flat(CAP)), line([l, h + 3.4, THICK], [r, h + 3.4, THICK]), line([l, h + 3.4, back], [r, h + 3.4, back])); if (outer) list.push(line([l, -2, back], [r, -2, back], 1.2)); };
  /** Die Kante, an der die Wand aufhört. */
  const end = (u: number) => list.push(paint(slab(u - 0.5, u + 0.5, 0, h, back, THICK), flat(CAP)), line([u, 0, THICK], [u, h + 3, THICK]), line([u, h + 3.4, back], [u, h + 3.4, THICK]), ...(outer ? [] : [line([u, 0, 0], [u, h + 3, 0], 1.2)]));
  for (const hole of cuts) {
    const { l, r, low: b, high: t, kind } = hole, up = Math.min(t, h);
    if (b >= h) { solid(at, r, 0, h); top(at, r); at = r; continue; }
    solid(at, l, 0, h); top(at, l); solid(l, r, 0, b); if (t < h) { solid(l, r, t, h); top(l, r); } else if (b > 0) top(l, r);
    at = r;
    if (isPassage(hole) || kind === "haustuer") {
      // Gerahmt, mit glatter Laibung. Ein offener Durchgang hat kein Türblatt.
      const front = THICK + 3;
      for (const [u, s] of [[l, 1], [r, -1]] as const) { const [x0, x1] = s > 0 ? [u - 8, u + 2] : [u - 2, u + 8], [rim, out] = s > 0 ? [x1, x0] : [x0, x1]; list.push(paint(slab(x0, x1, 0, up, kind === "haustuer" ? back : 0, front), flat(LINING)), line([rim, 0, front], [rim, up, front], 1.3), line([out, 0, front], [out, up, front], 1)); if (t >= h) list.push(paint(slab(x0, x1, h, h + 4, back, front), flat(LINING)), line([x0, h + 4, front], [x1, h + 4, front], 1)); }
      if (t < h) list.push(paint(slab(l - 8, r + 8, t - 2, t + 8, 0, front), flat(LINING)), line([l + 2, t - 2, front], [r - 2, t - 2, front], 1.3), line([l - 8, t + 8, front], [r + 8, t + 8, front], 1));
      if (kind === "haustuer") { const high = Math.min(t - 2, h + 2); list.push(paint(slab(l + 2, r - 2, 0, high, -4, 3), DOOR), ...(h > 150 ? [20, 50, 80].map((u) => line([l + 16, (high * u) / 100 + 14, 3.4], [r - 16, (high * u) / 100 + 14, 3.4], 0.9)) : []), ...(h > 90 ? [paint(slab(l + 32, r - 32, 62, 70, 2, 4.4), COAL), paint(pill([r - 16, 104, 4], [r - 30, 104, 8], 2.2, 2, 8), STEEL)] : [])); }
      if (kind === "tuer" && hole.hinge) {
        const first = (hole.hinge === "from") === (hole.l < hole.r), w = r - l - 8, high = Math.min(t - 6, h + 3);
        list.push(...settled([paint(slab(0, w, 1, high, -2.5, 2.5), LEAF), line([0, high, 2.6], [w, high, 2.6]), ...(h > 90 ? [paint(pill([w - 9, 96, 3], [w - 20, 96, 6], 1.8, 1.6, 7), COAL)] : [])], { x: (first ? l + 4 : r - 4) / 100, z: (THICK + 4) / 100, yaw: first ? -1.25 : Math.PI + 1.25 }));
      }
      continue;
    }
    // Ein Fenster: Der Rahmen liegt auf der Wand auf. Steckte er darin, fehlte ihm ein Stück der Kontur.
    const bars = Array.from({ length: hole.bars }, (_, n) => l + ((n + 1) / (hole.bars + 1)) * (r - l)), front = THICK + 5;
    if (up - b > 30) for (const u of [l, r, ...bars]) list.push(paint(slab(u - 4, u + 4, b, up, -3, front), frame));
    if (t <= h) list.push(paint(slab(l - 4, r + 4, t - 7, t + 1, -3, front), frame));
    list.push(kind === "glas" ? paint(slab(l - 4, r + 4, 0, 8, -4, THICK + 3), frame) : paint(slab(l - 9, r + 9, b - 5, b + 3, -3, THICK + 20), frame));
  }
  solid(at, to, 0, h); top(at, to); if (ends[0]) end(from); if (ends[1]) end(to);
  return list;
}

export type WallLook = { id: string; dir: Dir; outer: boolean; full: Mesh; half: Mesh; low: Mesh; /** Was an ihr hängt und mit ihr verschwindet. */ hangs: Mesh | null };
export type Shell = {
  walls: WallLook[]; /** Die Decke, und wie sie vorn bis zu uns weitergeht, solange wir im Zimmer stehen. */ lid: Mesh; canopy: Mesh;
  /** Die Hauswand neben dem ersten und dem letzten Zimmer einer Reihe. */ facade: Mesh | null;
  /** Die Scheiben als Flächen: Mit ihnen malt die Sonne auf die Karte vom Boden. */ light: Mesh | null; floors: readonly Rect[];
};
export function shellOf(room: Room, { house, walls, panes, hangs = [], lids = [] }: { house: House; walls: readonly Wall[]; panes: readonly Pane[]; /** Was an der Rückwand hängt, und was an der Decke. */ hangs?: readonly Mesh[]; lids?: readonly Mesh[] }): Shell {
  const [x0, x1, , z1] = room.rect, { look } = room, [wall, side, lid] = [look.wall, look.side, look.lid].map(dyed), frame = look.frame ? dyed(look.frame) : COAL, mine = walls.filter((one) => one.room === room);
  const looks = mine.map(({ id, dir, from, to, outer, holes }): WallLook => {
    const { x, z, yaw, u } = PLACE[dir](room.rect), [a, b] = [u(from), u(to)].sort((p, q) => p - q), cuts = holes.map((hole): Cut => { const [l, r] = [u(hole.from), u(hole.to)].sort((p, q) => p - q); return { ...hole, l, r, hinge: hole.hinge && (u(1) > u(0) ? hole.hinge : hole.hinge === "from" ? "to" : "from") }; }).sort((p, q) => p.l - q.l);
    // Frei endet sie, wo an der Ecke keine andere Wand anschliesst.
    const ends = [a, b].map((v) => !mine.some((one) => one.dir !== dir && (one.dir === "N" || one.dir === "S") !== (dir === "N" || dir === "S") && touches(one, room.rect, dir, v, u))) as [boolean, boolean];
    const make = (h: number) => toWorld(join(...settled(wallAt(a, b, cuts, h, dir === "N" || dir === "S" ? wall : side, frame, outer, ends), { x, z, yaw })));
    return { id, dir, outer, full: make(HIGH), half: make(HALF), low: make(LOW), hangs: dir === "N" && hangs.length ? toWorld(join(...hangs)) : null };
  });
  const darker = ({ base, dark }: Tone, k: number): Tone => ({ base: base.map((v) => v * k) as unknown as Tone["base"], dark: dark.map((v) => v * k * 0.95) as unknown as Tone["dark"], gloss: -1 }), beam = darker(lid, 0.9), count = Math.max(1, Math.round((x1 - x0) / 1.5));
  const roof = (from: number, to: number) => [paint(slab(x0 * 100, x1 * 100, HIGH, HIGH + 12, from * 100, to * 100), flat(lid)), ...Array.from({ length: count }, (_, n) => { const x = (x0 + ((n + 0.5) * (x1 - x0)) / count) * 100; return paint(slab(x - 7.5, x + 7.5, HIGH - 11, HIGH + 1, from * 100, to * 100), beam); })];
  // Nur wo es wirklich zu Ende ist: links und rechts von der ganzen Reihe.
  const last = (["W", "E"] as const).filter((dir) => mine.some((one) => one.dir === dir && one.outer)), facade = last.flatMap((dir) => { const s = dir === "W" ? -1 : 1, x = (dir === "W" ? x0 : x1) * 100, [l, r] = s < 0 ? [x - 900, x - OUT] : [x + OUT, x + 900]; return [paint(slab(l, r, -20, HIGH + 60, z1 * 100 - 14, z1 * 100), flat(side)), ...[110, 228, 346].map((y) => line([l, y, z1 * 100 + 0.6], [r, y, z1 * 100 + 0.6], 0.8))]; });
  return { walls: looks, lid: toWorld(join(...roof(room.rect[2], z1), ...lids)), canopy: toWorld(join(...roof(z1, z1 + 7))), facade: facade.length ? toWorld(join(...facade)) : null, light: raysOf(panes), floors: floorsOf(room, house) };
}
/** Steht an diesem Ende der Wand eine andere im selben Zimmer? */
function touches(one: Wall, [x0, x1, z0, z1]: Rect, dir: Dir, v: number, u: (w: number) => number): boolean {
  const across = dir === "N" || dir === "S", corner = across ? { W: x0, E: x1, N: 0, S: 0 }[one.dir] : { N: z0, S: z1, W: 0, E: 0 }[one.dir], here = { N: z0, S: z1, W: x0, E: x1 }[dir];
  return Math.abs(u(corner) - v) < 1 && one.from <= here + 0.01 && one.to >= here - 0.01;
}
function raysOf(panes: readonly Pane[]): Mesh | null {
  if (!panes.length) return null; const data = new Float32Array(panes.length * 4 * STRIDE), index: number[] = [];
  panes.forEach(({ axis, at, box: [l, r, b, t] }, n) => { [[l, b], [r, b], [r, t], [l, t]].forEach(([u, y], k) => data.set(axis ? [at, y, u] : [u, y, at], (n * 4 + k) * STRIDE)); index.push(...[0, 1, 2, 0, 2, 3].map((k) => n * 4 + k)); });
  return { data, index: new Uint16Array(index) };
}

/** Was zur ganzen Etage gehört und nur von oben zu sehen ist: ihr Sockel. */
export function baseOf(storey: number, house: House): Mesh { const [x0, x1, z0, z1] = hullOf(storey, house); return toWorld(paint(slab(x0 * 100 - OUT, x1 * 100 + OUT, -42, -2.2, z0 * 100 - OUT, z1 * 100 + OUT), SKIN)); }
const rail = (p: V3, q: V3): Mesh[] => { const far = Math.hypot(q[0] - p[0], q[2] - p[2]), count = Math.max(1, Math.round(far / 32)); return [paint(pill([p[0], 96, p[2]], [q[0], 96, q[2]], 2.6, 2.6, 7), COAL), paint(pill([p[0], 12, p[2]], [q[0], 12, q[2]], 1.6, 1.6, 6), COAL), ...Array.from({ length: count + 1 }, (_, n) => { const t = n / count, x = p[0] + (q[0] - p[0]) * t, z = p[2] + (q[2] - p[2]) * t; return paint(pill([x, 0, z], [x, 96, z], n % 4 ? 0.9 : 2, n % 4 ? 0.9 : 2, 5), COAL); })]; };
/** Ein Geländer rings um ein Rechteck, ausser an einer Seite. */
const fence = ([x0, x1, z0, z1]: Rect, open: Dir): Mesh[] => { const [l, r, b, f] = [x0 * 100 + 4, x1 * 100 - 4, z0 * 100 + 4, z1 * 100 - 4]; return ([["N", [l, 0, b], [r, 0, b]], ["E", [r, 0, b], [r, 0, f]], ["S", [r, 0, f], [l, 0, f]], ["W", [l, 0, f], [l, 0, b]]] as [Dir, V3, V3][]).filter(([dir]) => dir !== open).flatMap(([, p, q]) => rail(p, q)); };
/** Der Balkon: Platte und Geländer. */
export function balconyOf([x0, x1, z0, z1]: Rect, at: Dir): Mesh[] { const [l, r, b, f] = [x0 * 100, x1 * 100, z0 * 100, z1 * 100]; return [paint(slab(l, r, -26, -3, b, f), DECK), ...Array.from({ length: Math.max(0, Math.round((r - l) / 60) - 1) }, (_, n) => stroke([[l + (n + 1) * 60, -2.6, b + 6], [l + (n + 1) * 60, -2.6, f - 4]], 0.7)), ...fence([x0, x1, z0, z1], at)]; }
/** Die Treppe. Unten stehen ihre Stufen, oben schützt ein Geländer das Loch; frei bleibt dort die Seite, an der man ankommt. */
export const STEPS = 14;
export function stairsOf(house: House, storey: number, rise: number): Mesh[] {
  if (!climbs(house)) return []; const { rect: [x0, x1, z0, z1], foot } = house.stairs!; if (storey > 0) return fence([x0, x1, z0, z1], foot === "S" ? "N" : "S");
  const [l, r] = [x0 * 100 + 6, x1 * 100 - 6], deep = ((z1 - z0) * 100) / STEPS, high = (rise * 100) / STEPS;
  return Array.from({ length: STEPS }, (_, n) => { const near = foot === "S" ? z1 * 100 - n * deep : z0 * 100 + (n + 1) * deep, y = (n + 1) * high; return [paint(slab(l, r, y - 5, y, near - deep - 3, near), OAK), line([l, y, near + 0.4], [r, y, near + 0.4], 1.1), paint(slab(l, l + 5, y - 16, y - 5, near - deep, near), COAL), paint(slab(r - 5, r, y - 16, y - 5, near - deep, near), COAL)]; }).flat();
}
export const inkOf = (look: Room["look"]) => [rgb(look.floor[0]), rgb(look.floor[1])] as const;
