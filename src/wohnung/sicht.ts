import type { Mesh } from "@/figur3d/formen";
import type { M4, V3 } from "@/figur3d/mathe";
import { isPassage, joined, type Room, type Wall } from "@/wohnung/lageplan";

/**
 * Was im Bild ist. Ein Zimmer ist ein einziges Netz; damit wir nicht alles
 * malen, was seitlich oder hinter uns liegt, wird es in Häppchen geteilt, und
 * jedes kennt seine Schachtel. Gebaut wird der Reihe nach, deshalb liegt in
 * einem Häppchen auch im Raum Nachbarliches. Und in ein Zimmer hinter einer
 * Wand sieht man nur durch einen Durchgang: Von ihm wird nur gemalt, was in
 * dessen Rahmen liegt. Alles hier ist rein.
 */
export type Chunk = { from: number; count: number; box: readonly [number, number, number, number, number, number] };
/** Zahlen je Ecke im Netz; die ersten drei sind der Ort. */
const STRIDE = 16;

/** Von den Wänden zu den Dingen gebaut, andersherum gemalt: Was ein Möbel verdeckt, kostet dann nichts mehr. */
export function nearFirst({ data, index }: Mesh): Mesh {
  const turned = new Uint16Array(index.length);
  for (let n = 0; n < index.length; n += 3) for (let k = 0; k < 3; k += 1) turned[index.length - 3 - n + k] = index[n + k];
  return { data, index: turned };
}
export function chunksOf({ data, index }: Mesh, size = 400): Chunk[] {
  const list: Chunk[] = [];
  for (let from = 0; from < index.length; from += size * 3) {
    const count = Math.min(size * 3, index.length - from), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let n = from; n < from + count; n += 1) for (let k = 0; k < 3; k += 1) { const value = data[index[n] * STRIDE + k]; low[k] = Math.min(low[k], value); high[k] = Math.max(high[k], value); }
    list.push({ from, count, box: [low[0], low[1], low[2], high[0], high[1], high[2]] });
  }
  return list;
}
/** So steht eine Ecke auf der Grafikkarte: der Ort genau, Richtungen und Farben so fein, wie man es sieht. Das sind 40 Bytes statt 64, und sie werden in jedem Bild gelesen. Reihenfolge und Grössen wie im Netz. */
export const PACK = [{ size: 3, kind: "FLOAT", at: 0 }, { size: 3, kind: "SHORT", at: 12 }, { size: 3, kind: "SHORT", at: 20 }, { size: 3, kind: "UNSIGNED_BYTE", at: 28 }, { size: 3, kind: "UNSIGNED_BYTE", at: 32 }, { size: 1, kind: "FLOAT", at: 36 }] as const, PACKED = 40;
export function packed(data: Float32Array): ArrayBuffer {
  const count = data.length / STRIDE, room = new ArrayBuffer(count * PACKED), to = new DataView(room);
  for (let n = 0; n < count; n += 1) {
    const from = n * STRIDE, place = n * PACKED;
    for (let k = 0; k < 3; k += 1) to.setFloat32(place + k * 4, data[from + k], true);
    for (let k = 0; k < 3; k += 1) { to.setInt16(place + 12 + k * 2, Math.round(Math.max(-1, Math.min(1, data[from + 3 + k])) * 32767), true); to.setInt16(place + 20 + k * 2, Math.round(Math.max(-1, Math.min(1, data[from + 6 + k])) * 32767), true); }
    for (let k = 0; k < 3; k += 1) { to.setUint8(place + 28 + k, Math.round(Math.max(0, Math.min(1, data[from + 9 + k])) * 255)); to.setUint8(place + 32 + k, Math.round(Math.max(0, Math.min(1, data[from + 12 + k])) * 255)); }
    to.setFloat32(place + 36, data[from + 15], true);
  }
  return room;
}
/** Lauter Blicke um eine Richtung herum, und wie weit sie davon abweichen (im Bogenmass). */
export type Gaze = { way: V3; off: number };
/**
 * Wer immer aus derselben Ecke schaut, sieht jedes Ding nur von einer Seite:
 * Die Farbe braucht die Dreiecke, die uns ansehen, die Kontur die, die
 * wegschauen. Was je nach Platz im Bild beides sein kann, steht in beiden
 * Listen. So wird von jedem Zimmer nur die Hälfte gerechnet, und im Bild ist es
 * dasselbe.
 */
export function facing({ data, index }: Mesh, gazes: readonly Gaze[]): { front: Uint16Array; back: Uint16Array } {
  // Das läuft beim Öffnen über jedes Dreieck der Wohnung, deshalb ohne kleine Listen dazwischen.
  const front = new Uint16Array(index.length), back = new Uint16Array(index.length), edge = gazes.map(({ off }) => Math.sin(off)); let f = 0, b = 0;
  for (let n = 0; n < index.length; n += 3) {
    const p = index[n] * STRIDE, q = index[n + 1] * STRIDE, r = index[n + 2] * STRIDE, ux = data[q] - data[p], uy = data[q + 1] - data[p + 1], uz = data[q + 2] - data[p + 2], vx = data[r] - data[p], vy = data[r + 1] - data[p + 1], vz = data[r + 2] - data[p + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, long = Math.sqrt(x * x + y * y + z * z); let before = long < 1e-9, behind = before;
    for (let k = 0; k < gazes.length; k += 1) { const { way } = gazes[k], turned = x * way[0] + y * way[1] + z * way[2]; if (turned < edge[k] * long) before = true; if (turned > -edge[k] * long) behind = true; }
    if (before) { front.set(index.subarray(n, n + 3), f); f += 3; } if (behind) { back.set(index.subarray(n, n + 3), b); b += 3; }
  }
  return { front: front.slice(0, f), back: back.slice(0, b) };
}
/** Liegt dieser Blick ganz in einem davon? `half`: so weit geht das Bild von seiner Mitte bis in die Ecke. */
export const gazesAt = (gazes: readonly Gaze[], way: V3, half: number): boolean => gazes.some((one) => Math.acos(Math.min(1, one.way[0] * way[0] + one.way[1] * way[1] + one.way[2] * way[2])) + half <= one.off);

/** Ein Ausschnitt vom Bild: links, unten, rechts, oben, je von -1 bis 1. */
export type Part = readonly [number, number, number, number];
export const ALL: Part = [-1, -1, 1, 1];
/** Liegt die Schachtel ganz neben, über, unter oder hinter dem Ausschnitt? `edge` lässt Platz für die Kontur. */
export function inView(view: M4, [x0, y0, z0, x1, y1, z1]: Chunk["box"], edge = 0.03, [l, d, r, u]: Part = ALL): boolean {
  let left = 0, right = 0, below = 0, above = 0, behind = 0;
  for (let n = 0; n < 8; n += 1) {
    const x = n & 1 ? x1 : x0, y = n & 2 ? y1 : y0, z = n & 4 ? z1 : z0, w = view[3] * x + view[7] * y + view[11] * z + view[15], a = view[0] * x + view[4] * y + view[8] * z + view[12], b = view[1] * x + view[5] * y + view[9] * z + view[13];
    if (a < w * (l - edge)) left += 1; if (a > w * (r + edge)) right += 1; if (b < w * (d - edge)) below += 1; if (b > w * (u + edge)) above += 1; if (w <= 0) behind += 1;
  }
  return left < 8 && right < 8 && below < 8 && above < 8 && behind < 8;
}
/** Die Stücke, die zu sehen sind; was aneinanderliegt, wird eins. */
export function visible(view: M4, chunks: readonly Chunk[], part: Part = ALL): { from: number; count: number }[] {
  const list: { from: number; count: number }[] = [];
  for (const { from, count, box } of chunks) { if (!inView(view, box, 0.03, part)) continue; const last = list.at(-1); if (last && last.from + last.count === from) last.count += count; else list.push({ from, count }); }
  return list;
}
/** Der Ausschnitt, den ein Rechteck in der Welt einnimmt. Steht eine Ecke neben oder hinter uns, ist es das ganze Bild. */
function partOf(view: M4, points: readonly V3[]): Part {
  let [l, b, r, t] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y, z] of points) { const w = view[3] * x + view[7] * y + view[11] * z + view[15]; if (w < 0.2) return ALL; const a = (view[0] * x + view[4] * y + view[8] * z + view[12]) / w, c = (view[1] * x + view[5] * y + view[9] * z + view[13]) / w; l = Math.min(l, a); r = Math.max(r, a); b = Math.min(b, c); t = Math.max(t, c); }
  return [l, b, r, t];
}
const shared = (a: Part, b: Part): Part | null => { const one: Part = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]; return one[2] - one[0] > 0.002 && one[3] - one[1] > 0.002 ? one : null; };
const around = (a: Part, b: Part): Part => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
/**
 * Was man aus einem Zimmer sieht: es selbst und seine Reihe ganz, und dahinter
 * jedes Zimmer, in das ein Durchgang blicken lässt, in dessen Rahmen. Was vor
 * uns läge, fehlt: Dort schauen wir hinein wie in ein Puppenhaus.
 */
export function glimpses(view: M4, rooms: readonly Room[], walls: readonly Wall[], from: Room): Map<Room, Part> {
  const seen = new Map<Room, Part>(), front = from.rect[3], behind = rooms.filter(({ storey, rect }) => storey === from.storey && rect[3] < front + 0.01), queue: [Room, Part, number][] = [];
  for (const room of behind) { const [x0, x1, z0, z1] = room.rect; if (z1 > front - 0.01 && inView(view, [x0, -0.1, z0, x1, 4.9, z1 + 3])) { seen.set(room, ALL); queue.push([room, ALL, 0]); } }
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [room, part, deep] = next; if (deep > 4) continue;
    const goes = (to: Room | undefined, through: Part | null) => { if (!to || !through) return; const old = seen.get(to), whole = old ? around(old, through) : through; if (old && whole.every((v, n) => Math.abs(v - old[n]) < 0.001)) return; seen.set(to, whole); queue.push([to, whole, deep + 1]); };
    for (const { room: own, dir, at, holes } of walls) {
      if (own !== room || dir === "S") continue;
      for (const hole of holes) if (isPassage(hole)) {
        const across = dir === "N", middle = (hole.from + hole.to) / 2, high = hole.high / 100, points = [hole.from, hole.to].flatMap((u) => [0, high].map((y): V3 => (across ? [u, y, at] : [at, y, u]))), [x, z] = across ? [middle, at - 0.3] : [at + (dir === "E" ? 0.3 : -0.3), middle];
        goes(behind.find(({ rect: [a, b, c, d] }) => x > a && x < b && z > c && z < d), shared(part, partOf(view, points)));
      }
    }
    for (const to of behind) if (to !== room && joined(to, room)) goes(to, part);
  }
  return seen;
}
