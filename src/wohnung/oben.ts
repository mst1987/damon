import { chain, clamp, ease, type M4, type V3 } from "@/figur3d/mathe";
import { HALF, HIGH, LOW } from "@/wohnung/huelle";
import { passing, type Frame } from "@/wohnung/kamera";
import { HOUSE, joined, middleOf, type Dir, type House, type Rect, type Room, type Wall } from "@/wohnung/lageplan";
import type { Gaze } from "@/wohnung/sicht";
import { lensOf, type Camera } from "@/wohnung/welt";

/**
 * Der dritte Platz: von schräg oben, wie auf ein Puppenhaus. Wir stehen links
 * vorn über der Wohnung, weit weg und mit langer Brennweite, damit nichts
 * stürzt. Zu sehen ist ein Zimmer oder die ganze Etage. Wie weit weg wir dafür
 * müssen und welche Wand uns im Weg steht, folgt aus dem Hausplan: Was vor dem
 * Zimmer liegt, fährt bis auf einen Sockel herunter, was dahinter und daneben
 * liegt, bleibt halb stehen. Alles hier ist rein.
 */
export const ABOVE = { yaw: 0.6, pitch: -0.66, fov: 0.34, /** Hochkant passt die ganze Wohnung besser ins Bild, wenn wir weiter herumgehen und steiler schauen. */ tall: { yaw: 1.12, pitch: -0.94 } };
/** So hoch steht eine Wand: ganz, halb, oder nur noch ihr Sockel. */
export const STANDS_AT = { full: 1, half: HALF / HIGH, low: LOW / HIGH };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Aus diesen Richtungen schauen wir, wenn wir oben stehen: am PC immer aus derselben, am Telefon auch auf dem Weg zur ganzen Wohnung. Was davon wegschaut, muss niemand rechnen (`facing` in `sicht.ts`). */
export const GAZES: readonly Gaze[] = [0, 0.25, 0.5, 0.75, 1].map((t) => { const yaw = mix(ABOVE.yaw, ABOVE.tall.yaw, t), pitch = mix(ABOVE.pitch, ABOVE.tall.pitch, t); return { way: [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], off: t === 0 ? 0.455 : t === 1 ? 0.22 : 0.28 }; });

/** Wohin wir schauen, und von wie weit weg. */
type Shot = { at: V3; far: number; yaw: number; pitch: number };
const corners = ([x0, x1, z0, z1]: Rect, high: number): V3[] => [[x0, 0, z0], [x1, 0, z0], [x0, 0, z1], [x1, 0, z1], [x0, high, z0], [x1, high, z0], [x1, high, z1]];
/** So hoch ist die Kopfzeile am PC, als Teil der halben Bildhöhe: Dahinter liegt nur Wand. */
const HEADLINE = 0.26;
/** So weit weg und so verschoben, dass diese Punkte gerade ins Bild passen. `rim`: über 1 darf etwas über den Rand hinaus. `head`: So viel bleibt oben und unten frei, `drop`: und so viel tiefer sitzt das Ganze. */
function fit(points: readonly V3[], yaw: number, pitch: number, aspect: number, rim: number, head = 0, drop = 0): Shot {
  const { right, up, ahead } = lensOf({ eye: [0, 0, 0], yaw, pitch, fov: ABOVE.fov }, aspect), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], tan = Math.tan(ABOVE.fov / 2), own = points.map((p) => [dot(p, right), dot(p, up), dot(p, ahead)] as const); let far = 40, mx = 0, my = 0;
  for (let n = 0; n < 80; n += 1) {
    const x = own.map(([a, , d]) => (a - mx) / ((far + d) * tan * aspect)), y = own.map(([, b, d]) => (b - my) / ((far + d) * tan)), [l, r, b, t] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
    mx += ((l + r) / 2) * far * tan * aspect; my += ((b + t) / 2 + drop) * far * tan * 0.9; far = Math.max(8, far * (1 + (Math.max((r - l) / 2 / rim, (t - b) / 2 / (rim - head)) - 1) * 0.7));
  }
  // Gedreht und gefahren wird um einen Punkt auf Brusthöhe, nicht um einen in der Luft.
  const eye = [0, 1, 2].map((k) => right[k] * mx + up[k] * my - ahead[k] * far), long = (1.1 - eye[1]) / ahead[1];
  return { at: [eye[0] + ahead[0] * long, 1.1, eye[2] + ahead[2] * long], far: long, yaw, pitch };
}
const SHOTS = new WeakMap<House, Map<string, Shot>>();
/** Gerechnet wird jeder Blick nur einmal je Bildformat. */
function shotOf(house: House, what: Room | number, { wide, aspect }: Frame): Shot {
  let known = SHOTS.get(house); if (!known) SHOTS.set(house, (known = new Map())); const name = `${typeof what === "number" ? what : what.name} ${aspect.toFixed(3)}`; let shot = known.get(name);
  if (!shot) {
    if (typeof what === "number") { const { yaw, pitch } = wide ? ABOVE : ABOVE.tall; shot = fit([...house.rooms.filter(({ storey }) => storey === what).flatMap(({ rect }) => corners(rect, 3.6)), ...(house.balconies ?? []).filter(({ storey }) => storey === what).flatMap(({ rect }) => corners(rect, 1))], yaw, pitch, aspect, 0.95, wide ? 0.13 : 0.2); }
    // Ein Zimmer: vorn darf ein Streifen Boden fehlen. Am Telefon wäre es sonst zu klein, dort geht es an den Seiten über den Rand.
    else { const [x0, x1, z0, z1] = what.rect; shot = fit(corners([x0, x1, z0, z1 - Math.min(1.3, (z1 - z0) * 0.15)], 2.5), ABOVE.yaw, ABOVE.pitch, aspect, wide ? 1.04 : 1.3, wide ? 0.12 : 0, wide ? HEADLINE : 0); }
    if (known.size > 60) known.clear(); known.set(name, shot);
  }
  return shot;
}
const blend = (a: Shot, b: Shot, t: number): Shot => (t <= 0 ? a : { at: [0, 1, 2].map((n) => mix(a.at[n], b.at[n], t)) as unknown as V3, far: mix(a.far, b.far, t), yaw: mix(a.yaw, b.yaw, t), pitch: mix(a.pitch, b.pitch, t) });

/** So weit läuft er am Telefon um die Mitte herum, ohne dass das Bild mitgeht. */
const ROAMS = 1.2;
export type Overlook = { /** Wie in `View`. */ place: number; near: number; him: V3; /** 0 ein Zimmer, 1 die ganze Etage. */ whole: number; /** Welche, wenn es nicht die dieses Zimmers ist. */ storey?: number; x: number; y: number };
export function aboveCamera({ place, near, him, whole, storey, x, y }: Overlook, frame: Frame, house: House = HOUSE): Camera {
  const { wide, aspect } = frame, { fov } = ABOVE, tan = Math.tan(fov / 2), { from, to, t } = passing(place, house), k = ease(clamp(t, 0, 1));
  const needs = (across: number, upright: number) => Math.max(across / (2 * tan * aspect), upright / (2 * tan)), room = blend(shotOf(house, from, frame), shotOf(house, to, frame), k), all = whole > 0 ? shotOf(house, storey ?? (t < 0.5 ? from : to).storey, frame) : room, shot = blend(room, all, ease(whole)), him2 = wide ? needs(5.6, 4.6) : needs(3.6, 5);
  // Am PC passt das ganze Zimmer ins Bild, da steht es still, und er läuft darin herum: So muss es dafür auch nicht neu gemalt werden. Am Telefon passt es nicht ganz; dort geht das Bild mit, sobald er sich weiter von der Mitte entfernt.
  const share = mix(wide ? 0 : 0.45 * (1 - ease(whole)), 1, near), within = (n: 0 | 2) => { const [a, b] = [0, 1].map((side) => mix(from.rect[n + side], to.rect[n + side], k)), goal = clamp(him[n], a, b), off = goal - shot.at[n]; return mix(shot.at[n] + Math.sign(off) * Math.max(0, Math.abs(off) - ROAMS), him[n], near); }, pull: V3 = [within(0), mix(shot.at[1], him[1] + 1, near), within(2)];
  const at = shot.at.map((value, n) => mix(value, pull[n], share)), far = mix(shot.far, him2, near), yaw = mix(shot.yaw, ABOVE.yaw, near) + 0.03 * x, pitch = mix(shot.pitch, ABOVE.pitch, near) - 0.012 * y, [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return { eye: [at[0] - sy * cp * far, at[1] - sp * far, at[2] + cy * cp * far], yaw, pitch, fov };
}

const OUT: Record<Dir, readonly [number, number]> = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }, AHEAD = [Math.sin(ABOVE.yaw), -Math.cos(ABOVE.yaw)] as const;
/** Wie weit hinten im Blick ein Zimmer liegt. */
const depth = (room: Room) => middleOf(room) * AHEAD[0] + ((room.rect[2] + room.rect[3]) / 2) * AHEAD[1];
/** Steht diese Wand im Bild vor dem Zimmer, um das es geht? */
function hides({ room, dir, at, from, to }: Wall, focus: Room): boolean {
  const aside = (x: number, z: number) => x * Math.cos(ABOVE.yaw) + z * Math.sin(ABOVE.yaw), [x0, x1, z0, z1] = focus.rect, [a, b] = dir === "N" || dir === "S" ? [aside(from, at), aside(to, at)] : [aside(at, from), aside(at, to)];
  return depth(room) < depth(focus) - 0.5 && b > aside(x0, z0) && a < aside(x1, z1);
}
/** Wie hoch eine Wand steht, wenn es um dieses Zimmer geht (oder um die ganze Etage). */
export function heightOf(wall: Wall, focus: Room | null): number {
  const { room, dir, outer, holes } = wall, { full, half, low } = STANDS_AT, away = OUT[dir][0] * AHEAD[0] + OUT[dir][1] * AHEAD[1] > 0.02;
  // An der Haustür bleibt so viel stehen, dass man sie erkennt.
  if (!away && holes.some(({ kind }) => kind === "haustuer")) return half;
  if (outer) return away && !(focus && !joined(room, focus) && hides(wall, focus)) ? full : low; if (!focus) return half; if (joined(room, focus)) return away ? full : low;
  return depth(room) < depth(focus) - 0.5 ? low : half;
}
/** Wie hoch gerade jede Wand steht. `open`: 0 sind wir im Zimmer, da steht alles ganz. */
export function heightsFrom({ place, whole, open }: { place: number; whole: number; open: number }, walls: readonly Wall[], house: House = HOUSE): (id: string) => number {
  if (open <= 0) return () => 1; const { from, to, t } = passing(place, house), k = ease(clamp(t, 0, 1)), all = ease(whole), up = ease(open);
  const known = new Map(walls.map((wall) => [wall.id, mix(1, mix(mix(heightOf(wall, from), heightOf(wall, to), k), heightOf(wall, null), all), up)])); return (id) => known.get(id) ?? 1;
}

/** Von oben gehört das Bild dem Zimmer: Die Zettel werden kleiner und rutschen an den unteren Rand. `drop` ist ein Stück der halben Bildhöhe. Stehen unten Antworten (`asked`), rutschen sie darüber, sonst läge der Zettel dahinter, um den es geht. */
export type Tuck = { size: number; drop: number };
export const tuckAt = (up: number, wide: boolean, asked = 0): Tuck => ({ size: mix(1, wide ? 0.6 : 0.68, up), drop: ((wide ? 0.42 : 0.37) - (wide ? 0.07 : 0.18) * asked) * up });
/** Was vor uns hängt, kommt mit: Es sitzt von `now` aus an derselben Stelle im Bild wie vorher von `front` aus, nur so viel kleiner und tiefer, wie `tuck` sagt. */
export function carried(front: Camera, now: Camera, { size, drop }: Tuck = { size: 1, drop: 0 }): M4 {
  const a = lensOf(front, 1), b = lensOf(now, 1), { eye } = front, dot = (v: V3) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
  const into = new Float32Array([a.right[0], a.up[0], -a.ahead[0], 0, a.right[1], a.up[1], -a.ahead[1], 0, a.right[2], a.up[2], -a.ahead[2], 0, -dot(a.right), -dot(a.up), dot(a.ahead), 1]);
  const back = new Float32Array([...b.right, 0, ...b.up, 0, -b.ahead[0], -b.ahead[1], -b.ahead[2], 0, ...now.eye, 1]);
  // Im Blick: seitlich und nach oben kleiner, und je weiter weg, desto weiter nach unten, damit es im Bild überall gleich viel ist.
  const press = new Float32Array([size, 0, 0, 0, 0, size, 0, 0, 0, drop / a.f, b.f / a.f, 0, 0, 0, 0, 1]);
  return chain(back, press, into);
}
/** Der Blick durch einen Punkt im Bild, von -1 bis 1. */
export function rayOf(camera: Camera, aspect: number, x: number, y: number, { size, drop }: Tuck = { size: 1, drop: 0 }): { from: V3; way: V3 } {
  const a = x / size, b = (y + drop) / size, { right, up, ahead, field } = lensOf(camera, aspect), way = [0, 1, 2].map((n) => right[n] * a * field[0] + up[n] * b * field[1] + ahead[n]), long = Math.hypot(...way);
  return { from: camera.eye, way: [way[0] / long, way[1] / long, way[2] / long] };
}
/** Trifft der Blick diese Schachtel? Dann wie weit weg. */
export function hitBox({ from, way }: { from: V3; way: V3 }, low: V3, high: V3): number | null {
  let first = 0, last = Infinity;
  for (let n = 0; n < 3; n += 1) { const a = (low[n] - from[n]) / (way[n] || 1e-9), b = (high[n] - from[n]) / (way[n] || 1e-9); first = Math.max(first, Math.min(a, b)); last = Math.min(last, Math.max(a, b)); }
  return first <= last ? first : null;
}
