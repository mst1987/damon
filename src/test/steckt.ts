import { STRIDE, type Mesh } from "@/figur3d/formen";
import { ankleOf, hipOf, legTo, skullFrame, tailLine, type Look } from "@/figur3d/haltung";
import { HEAD, JOINTS, SHOE, TAIL } from "@/figur3d/koerper";
import { add, chain, clamp, cross, dot, length, move, multiply, point, sub, times, turn, type V3 } from "@/figur3d/mathe";
import { armOf, spineOf } from "@/figur3d/rumpf";
import { Resident, SIZE, SPOTS, type Spot } from "@/wohnung/bewohner";
import { furnish } from "@/wohnung/moebel";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { RoomName } from "@/wohnung/vertrag";

/**
 * Steckt er im Möbel? Gerechnet an den echten Netzen und am echten Körper, ohne Bild:
 * Er sitzt da, steht auf, geht ein Stück und setzt sich wieder hin, und wir schauen
 * nach, wie tief Schuhe, Knie, Hände, Ellbogen, Schweif und Kopf dabei in etwas stecken.
 * Alles in Einheiten der Figur. Ein neuer Platz in `SPOTS` wird von selbst mitgeprüft.
 */
type Face = readonly [V3, V3, V3];
type Part = { faces: Face[]; low: V3; high: V3 };
const SCALE = SIZE * 100;

/** Ein Netz besteht aus vielen Teilen. Was Ecken teilt, gehört zusammen: ein Brett, ein Kissen, ein Bein. */
function partsOf({ data, index }: Mesh): Part[] {
  const spots: V3[] = [], known = new Map<number, number>(), of: number[] = [];
  for (let n = 0; n < data.length; n += STRIDE) { const at: V3 = [data[n] / SCALE, data[n + 1] / SCALE, data[n + 2] / SCALE], key = at.reduce((sum, value) => sum * 2 ** 17 + Math.round(value * 25) + 2 ** 16, 0); if (!known.has(key)) known.set(key, known.size); spots.push(at); of.push(known.get(key)!); }
  const up = [...known.values()], top = (n: number) => { while (up[n] !== n) n = up[n] = up[up[n]]; return n; }, parts = new Map<number, Part>();
  for (let n = 0; n < index.length; n += 3) { up[top(of[index[n]])] = top(of[index[n + 1]]); up[top(of[index[n + 1]])] = top(of[index[n + 2]]); }
  for (let n = 0; n < index.length; n += 3) {
    const face: Face = [spots[index[n]], spots[index[n + 1]], spots[index[n + 2]]], name = top(of[index[n]]), part = parts.get(name) ?? { faces: [], low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9] };
    part.faces.push(face); parts.set(name, part); part.low = part.low.map((low, k) => Math.min(low, ...face.map((at) => at[k]))) as unknown as V3; part.high = part.high.map((high, k) => Math.max(high, ...face.map((at) => at[k]))) as unknown as V3;
  }
  // Was flach auf dem Boden liegt, betritt er, und Papier ist kein Möbel.
  return [...parts.values()].filter(({ low, high }) => high[1] > 4 && high[1] - low[1] > 2);
}
/** Wie weit es bis zu einem Dreieck ist. */
function toFace(at: V3, [a, b, c]: Face): number {
  const ab = sub(b, a), ac = sub(c, a), up = cross(ab, ac), area = dot(up, up), ap = sub(at, a);
  if (area > 1e-9) { const v = dot(cross(ap, ac), up) / area, w = dot(cross(ab, ap), up) / area; if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(dot(ap, up)) / Math.sqrt(area); }
  return Math.min(...([[a, b], [b, c], [c, a]] as const).map(([from, to]) => { const way = sub(to, from), t = Math.max(0, Math.min(1, dot(sub(at, from), way) / (dot(way, way) || 1))); return length(sub(at, add(from, times(way, t)))); }));
}
/** Schräg nach oben, damit der Strahl keine Kante genau trifft. */
const RAY: V3 = [0.3217, 0.8731, 0.3669];
/** Durch ein Brett ist man schnell hindurch: Was dünner ist, zählt, als wäre es so dick. Ganz Dünnes liegt auf etwas, wie eine Tastatur, und zählt höchstens so viel mehr. */
const THICK = 12, MORE = 2.5;
/** Wie tief ein Punkt in einem Teil steckt: Ein Strahl verlässt es öfter, als er hineingeht. */
function depthIn(at: V3, { faces, low, high }: Part): number {
  if (at.some((value, k) => value < low[k] || value > high[k])) return 0;
  let crossed = 0;
  for (const [a, b, c] of faces) {
    const ab = sub(b, a), ac = sub(c, a), h = cross(RAY, ac), d = dot(ab, h); if (Math.abs(d) < 1e-9) continue;
    const s = sub(at, a), u = dot(s, h) / d; if (u < 0 || u > 1) continue;
    const q = cross(s, ab), v = dot(RAY, q) / d; if (v >= 0 && u + v <= 1 && dot(ac, q) / d > 1e-6) crossed += 1;
  }
  return crossed % 2 ? Math.min(...faces.map((face) => toFace(at, face))) * clamp(THICK / Math.min(high[0] - low[0], high[1] - low[1], high[2] - low[2]), 1, MORE) : 0;
}

const SOLE: readonly V3[] = [[-9, -SHOE.high, SHOE.heel + 2], [9, -SHOE.high, SHOE.heel + 2], [-11, -SHOE.high, SHOE.ball], [11, -SHOE.high, SHOE.ball], [0, SHOE.spring - SHOE.high, SHOE.toe]];
const PALM: readonly V3[] = [[0, 2, 0], [0, 7, 0], [-4, 9, 1], [4, 9, 1], [0, 14, 1]];
const SKULL: readonly V3[] = [[0, 0, 0], ...[-1, 1].flatMap((x) => [[44 * x, -30, 20], [44 * x, 30, 20], [44 * x, -30, -25], [40 * x, 30, -25]] as V3[])];
export type Limb = "Schuh" | "Knie" | "Hand" | "Ellbogen" | "Schweif" | "Kopf";
/** Die Stellen an ihm, die nirgends stecken dürfen. Der Hosenboden darf: Ein Polster gibt nach. */
function pointsOf(look: Look): [Limb, V3][] {
  const { pose } = look, spine = spineOf(pose), skull = multiply(spine.chest, skullFrame(pose)), found: [Limb, V3][] = [];
  for (const side of [-1, 1] as const) {
    const { joint, end } = legTo(hipOf(pose, side), ankleOf(pose, side), side, pose.seat), shoe = chain(spine.whole, move(...end), turn(side < 0 ? pose.lfp : pose.rfp, side < 0 ? pose.lfw : pose.rfw, 0)), { sleeve, hand } = armOf(look, side, spine);
    found.push(["Knie", point(spine.whole, joint)], ["Ellbogen", sleeve[6]], ["Schuh", point(spine.whole, end)]);
    for (const at of SOLE) { const [x, y, z] = point(shoe, at); found.push(["Schuh", [x, y + 1.5, z]]); }
    for (const at of PALM) found.push(["Hand", point(hand, at)]);
  }
  tailLine(JOINTS.tail, pose, TAIL.radius.length).forEach((at, n) => { if (n > 3 && n % 2 === 0) found.push(["Schweif", point(spine.hips, at)]); });
  for (const [x, y, z] of SKULL) found.push(["Kopf", point(skull, [x, HEAD.y + y, z - 4])]);
  return found;
}

export type Stuck = { limb: Limb; deep: number; /** Was er da gerade tut, und wo das Teil steht, in Einheiten der Möbel. */ when: string; part: string };
const built = new Map<RoomName, Part[]>();
const partsIn = (room: RoomName) => { const parts = built.get(room) ?? (({ stands, hangs }) => [...stands, ...hangs].flatMap(partsOf))(furnish(room)); built.set(room, parts); return parts; };
/** Was neben einem Platz steht: Weiter weg kommt er in der kurzen Zeit nicht. */
const NEAR = 260;
export const around = (room: RoomName, [x, , z]: V3) => partsIn(room).filter(({ low, high }) => Math.hypot(Math.max(low[0] - x, 0, x - high[0]), Math.max(low[2] - z, 0, z - high[2])) < NEAR);
/** Wie tief er in diesem Augenblick steckt: alles, was in einem der Teile ist. */
export function stuckNow(damon: Resident, parts: readonly Part[], when = ""): Stuck[] {
  const [x, y, z] = damon.at.map((value) => value / SIZE), found: Stuck[] = [];
  for (const [limb, [px, py, pz]] of pointsOf((damon as unknown as { last: Look }).last)) for (const part of parts) {
    const deep = depthIn([px + x, py + y, pz + z], part);
    if (deep > 1) found.push({ limb, deep, when, part: part.low.map((low, k) => `${Math.round(low * SCALE)} bis ${Math.round(part.high[k] * SCALE)}`).join(", ") });
  }
  return found;
}
/** Das Tiefste je Körperteil: Er ist dort, steht auf und geht ein paar Schritte, kommt zurück und setzt sich wieder. Wo er nur steht, geht es schneller. `stays` ist, wie lange er vorher dort bleibt: Je nachdem steht der Schweif anders, wenn er aufsteht. */
export function stuckAt(room: RoomName, name: SpotName, stays = 1): Stuck[] {
  const damon = new Resident(), worst = new Map<Limb, Stuck>(), { from } = (SPOTS[room] as Partial<Record<SpotName, Spot>>)[name]!, away = name === "platz" ? ((Object.keys(SPOTS[room]) as SpotName[]).find((one) => one !== name) ?? "platz") : "platz"; let frame = 0;
  damon.put(room, name);
  const [x, , z] = damon.at.map((value) => value / SIZE), near = around(room, [x, 0, z]), far = () => Math.hypot(damon.at[0] / SIZE - x, damon.at[2] / SIZE - z);
  const live = (when: string, seconds: number, until: () => boolean = () => false) => {
    for (let n = 0; n < seconds * 60 && !until(); n += 1) { damon.step(1 / 60); if ((frame += 1) % 4 === 0) for (const one of stuckNow(damon, near, when)) if (one.deep > (worst.get(one.limb)?.deep ?? 0)) worst.set(one.limb, one); }
  };
  live("ist dort", from ? stays : 0.6 * stays); if (away === name) return [...worst.values()];
  damon.go(room, away); live("geht weg", 6, () => far() > (from ? 115 : 60));
  damon.go(room, name); live("kommt", 9, () => damon.act !== "geht"); live("ist dort", from ? 1 : 0.4);
  return [...worst.values()];
}
