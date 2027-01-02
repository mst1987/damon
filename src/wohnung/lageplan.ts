import { add, chain, move, point, turn, type M4, type V3 } from "@/figur3d/mathe";
import type { RoomName } from "@/wohnung/vertrag";

/**
 * Der Hausplan. **Alles am Haus folgt hieraus**: Boden, Wände, Fenster, Türen,
 * Sonne, Damons Wege, wo wir stehen und was von oben zu sehen ist. Ein Zimmer
 * ist ein Eintrag in `HOUSE.rooms`. Wer eines dazustellt, schreibt nur diesen
 * Eintrag: Ein Durchgang gehört dem, der ihn nennt, und schneidet die Wand des
 * Nachbarn mit auf; was an nichts grenzt, wird von selbst eine Aussenwand, und
 * ein Fenster, vor dem nun ein Zimmer steht, ist zugemauert.
 * Innen sind alle Durchgänge offen, und jedes Zimmer hat zwei: So kann man im
 * Kreis gehen, und Damon nimmt immer den kürzesten Weg.
 *
 * Masse in Metern, eine Einheit der Welt. Hinten ist -z, dorthin schauen wir.
 * Jede Etage hat ihren eigenen Boden bei y = 0, gezeigt wird immer nur eine.
 */
export type Dir = "N" | "E" | "S" | "W";
/** Links, rechts, hinten, vorn. */
export type Rect = readonly [number, number, number, number];
export type Opening = {
  kind: "fenster" | /** Glas vom Boden an. */ "glas" | "tuer" | "haustuer" | /** Ein offener Durchgang ohne Türblatt: So sind die Zimmer verbunden. */ "gang";
  /** Hinten (N), vorn (S), links (W) oder rechts (E). */ side: Dir;
  /** Gemessen von der linken Ecke (hinten und vorn) oder von der hinteren (links und rechts). */ from: number; to: number;
  /** Unterkante und Oberkante, in Zentimetern. */ low?: number; high?: number; /** Sprossen. */ bars?: number; /** An welchem Ende die Tür hängt. */ hinge?: "from" | "to";
};
/** Je zwei Farben: im Licht, im Schatten. */
type Tint = readonly [string, string];
export type Look = { /** Rückwand und Vorderwand. */ wall: Tint; /** Die Seitenwände. */ side: Tint; lid: Tint; floor: Tint; frame?: Tint; /** 1 sind Platten, 0 Dielen. */ tiles?: number; /** Auch am Tag gedämpft. */ dim?: number };
export type Room = {
  name: string; title: string; /** 0 ist das Erdgeschoss. */ storey: number; rect: Rect;
  /** Der Platz in der Leiste oben. Ohne ihn kann Damon hinein, aber es gibt keinen Knopf. */ bar?: number;
  openings: readonly Opening[]; /** Hier steht keine Wand dazwischen. */ joins?: readonly string[];
  /** So weit neben der Mitte des Zimmers stehen die Möbel. */ off?: number; look: Look;
};
export type House = {
  rooms: readonly Room[];
  /** Wo die Treppe steht. Zu sehen ist sie erst, wenn es oben ein Zimmer gibt; bis dahin bleibt der Platz frei. */ stairs?: { rect: Rect; /** Hier ist ihr Fuss. */ foot: "N" | "S" };
  balconies?: readonly { rect: Rect; storey: number; /** Diese Seite liegt am Haus. */ at: Dir }[];
};
/** So hoch sind die Zimmer, und so viel liegt die nächste Etage höher. */
export const HIGH = 4.9, RISE = 5.2;
/** Die Möbel sind um einen Punkt gebaut, der so weit vor der Rückwand liegt. */
export const DEEP = 5;

const DAY: Look = { wall: ["#fbdcb2", "#efbd84"], side: ["#f3cb9a", "#e4ae73"], lid: ["#f0b579", "#dd9a5b"], floor: ["#f0e3c9", "#dcc49b"] };
const HALL: Look = { wall: ["#f7ead4", "#e0cba9"], side: ["#efdfc4", "#d6be99"], lid: ["#e6d2b0", "#cfb78f"], floor: ["#f3e7d2", "#dfc9a4"] };
export const HOUSE: House = {
  rooms: [
    { name: "kueche", title: "Küche", storey: 0, rect: [-13, -5, -9, -0.2], bar: 1, look: DAY, openings: [{ kind: "fenster", side: "N", from: 0.28, to: 2.5, low: 142 }, { kind: "fenster", side: "W", from: 3.4, to: 6.6 }] },
    { name: "heute", title: "Heute", storey: 0, rect: [-5, 3.8, -9, -0.2], bar: 2, look: DAY, joins: ["kueche"], openings: [{ kind: "glas", side: "N", from: 0.4, to: 8.4, bars: 3 }, { kind: "gang", side: "S", from: 0.1, to: 2.1 }] },
    { name: "arbeit", title: "Arbeit", storey: 0, rect: [3.8, 13, -9, -0.2], bar: 3, off: -0.5, openings: [{ kind: "fenster", side: "N", from: 0.4, to: 3.58, low: 104 }, { kind: "fenster", side: "E", from: 5, to: 7.4 }, { kind: "gang", side: "W", from: 6.5, to: 8.3 }, { kind: "gang", side: "S", from: 6.45, to: 8.25 }], look: { wall: ["#aad69b", "#80b672"], side: ["#97c687", "#6fa560"], lid: ["#3d6c5a", "#2b5244"], floor: ["#ece6d6", "#d3c8b0"] } },
    { name: "flur", title: "Flur", storey: 0, rect: [-5.8, 13, -0.2, 1.7], look: HALL, openings: [{ kind: "fenster", side: "E", from: 0.35, to: 1.55 }] },
    { name: "eingang", title: "Eingang", storey: 0, rect: [-5.8, -2.6, 1.7, 9.5], look: HALL, joins: ["flur"], openings: [{ kind: "haustuer", side: "S", from: 1.75, to: 2.95 }] },
    { name: "projekte", title: "Projekte", storey: 0, rect: [-13, -5.8, -0.2, 9.5], bar: 4, openings: [{ kind: "gang", side: "N", from: 5.1, to: 6.8 }, { kind: "gang", side: "E", from: 0.15, to: 1.75 }, { kind: "fenster", side: "W", from: 1.8, to: 7.2, bars: 2 }, { kind: "fenster", side: "S", from: 1.4, to: 5.6, bars: 2 }], look: { wall: ["#4a5768", "#333e4d"], side: ["#414d5d", "#2c3644"], lid: ["#242c37", "#1a2029"], floor: ["#b98f63", "#8f6a45"] } },
    { name: "post", title: "Post", storey: 0, rect: [-2.6, 4.6, 1.7, 9.5], bar: 5, openings: [{ kind: "gang", side: "W", from: 4.5, to: 6.3 }, { kind: "gang", side: "E", from: 5.6, to: 7.4 }, { kind: "fenster", side: "S", from: 1.4, to: 5.8, bars: 2 }], look: { wall: ["#eec163", "#d39f41"], side: ["#e5b555", "#c69238"], lid: ["#c99a4b", "#a97d36"], floor: ["#f2e6cf", "#dcc8a2"] } },
    { name: "gaming", title: "Hobby", storey: 0, rect: [4.6, 13, 1.7, 9.5], bar: 6, off: -0.1, openings: [{ kind: "gang", side: "N", from: 5.65, to: 7.45 }, { kind: "fenster", side: "E", from: 1.9, to: 5.1, low: 120 }, { kind: "fenster", side: "S", from: 2.4, to: 6, low: 140 }], look: { wall: ["#4f3fa4", "#3c2f88"], side: ["#43348f", "#332674"], lid: ["#2a2058", "#1e1642"], floor: ["#5c4cb4", "#43358f"], dim: 0.94 } },
  ],
  stairs: { rect: [-5.6, -4.45, 2.4, 7.6], foot: "S" },
  balconies: [{ rect: [-4.9, 3.8, -11.2, -9.15], storey: 0, at: "S" }],
};

/**
 * Möbel, die man einzeln umstellen kann. Gebaut sind sie um den Ursprung ihres
 * Zimmers; hier steht, wie weit sie davon wegstehen und wie sie gedreht sind.
 * Wege, Damons Plätze und was man antippt gehen mit.
 */
export type Stand = { /** Die Mitte, in Einheiten der Welt. */ x: number; z: number; /** So weit ist es nach links gedreht. Nur Vierteldrehungen: Wände und Wege bleiben gerade. */ yaw: number };
export const GROUPS = {
  couch: { x: 2.2, z: -0.25, yaw: 0 }, fernseher: { x: 4.34, z: -0.3, yaw: -Math.PI / 2 }, leseecke: { x: -5.4, z: -0.1, yaw: 0 }, anrichte: { x: 3.15, z: 0, yaw: 0 }, staffelei: { x: 3.63, z: 2.47, yaw: 0 }, pflanze: { x: 0.4, z: -1.5, yaw: 0 },
  esstisch: { x: 0, z: 0, yaw: 0 }, korb: { x: 0, z: 0, yaw: 0 }, schreibtisch: { x: 0, z: 0, yaw: 0 }, regal: { x: 5.04, z: -2, yaw: -Math.PI / 2 }, konsole: { x: 0.25, z: 1.7, yaw: 0 }, sport: { x: -2.3, z: 1.7, yaw: 0 },
} as const satisfies Record<string, Stand>;
export type GroupName = keyof typeof GROUPS;

/** Vom Stand hinaus, in Einheiten der Figur. */
function set({ x, z, yaw }: Stand, [a, y, b]: V3): V3 { const s = Math.sin(yaw), c = Math.cos(yaw); return [x * 100 + a * c + b * s, y, z * 100 - a * s + b * c]; }
/** Ein Punkt an einem Möbel, danach vom Zimmer aus gemessen. */
export const inGroup = (name: GroupName, at: V3): V3 => set(GROUPS[name], at);
/** Dasselbe für ein Rechteck am Boden: links, rechts, hinten, vorn. */
export function boxInGroup(name: GroupName, [l, r, b, f]: Rect): [number, number, number, number] { const p = inGroup(name, [l, 0, b]), q = inGroup(name, [r, 0, f]); return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[2], q[2]), Math.max(p[2], q[2])]; }

// --- Die Zimmer ------------------------------------------------------------------------------------
export const roomOf = (name: string, house: House = HOUSE): Room => { const one = house.rooms.find((room) => room.name === name); if (!one) throw new Error(`Kein Zimmer „${name}“ im Hausplan`); return one; };
/** Die Mitte zur Seite hin: Dort stehen wir. */
export const middleOf = ({ rect: [x0, x1] }: Room) => (x0 + x1) / 2;
/** Um diesen Punkt sind die Möbel gebaut. */
export const standOf = (room: Room): Stand => ({ x: middleOf(room) + (room.off ?? 0), z: room.rect[2] + DEEP, yaw: 0 });
/** Die Zimmer der Leiste, in ihrer Reihenfolge. */
export const barOf = (house: House = HOUSE): Room[] => house.rooms.filter(({ bar }) => bar !== undefined).sort((a, b) => a.bar! - b.bar!);
export const ORDER = barOf().map(({ name }) => name) as readonly RoomName[];
/** Wo die Möbel jedes Zimmers stehen, auch in denen ohne Knopf. */
export const STANDS: Record<string, Stand> = Object.fromEntries(HOUSE.rooms.map((room) => [room.name, standOf(room)]));
export const storeysOf = (house: House = HOUSE): number[] => [...new Set(house.rooms.map(({ storey }) => storey))].sort((a, b) => a - b);
/** Gibt es oben etwas? Dann steht die Treppe. */
export const climbs = (house: House = HOUSE) => !!house.stairs && house.rooms.some(({ storey }) => storey > 0);
/** Das Rechteck um eine ganze Etage. */
export const hullOf = (storey: number, house: House = HOUSE): Rect => house.rooms.filter((one) => one.storey === storey).map(({ rect }) => rect).reduce((a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])]);
/** In welchem Zimmer liegt dieser Punkt? */
export const roomAt = (x: number, z: number, storey = 0, house: House = HOUSE): Room | null => house.rooms.find(({ storey: on, rect: [x0, x1, z0, z1] }) => on === storey && x > x0 && x < x1 && z > z0 && z < z1) ?? null;
/** Ohne Wand dazwischen gehören sie zusammen: für die Sonne und für den Blick. */
export const joined = (a: Room, b: Room) => a === b || !!a.joins?.includes(b.name) || !!b.joins?.includes(a.name);
/** Zimmer einer Reihe haben dieselbe vordere Kante: Von dort schauen wir hinein, und von einem ins nächste geht es einfach zur Seite. */
export const sameRow = (a: Room, b: Room) => a.storey === b.storey && Math.abs(a.rect[3] - b.rect[3]) < 0.01;

// --- Wände ---------------------------------------------------------------------------------------------
export type Hole = { kind: Opening["kind"]; from: number; to: number; low: number; high: number; bars: number; /** Hier hängt das Türblatt. Fehlt es, zeichnet die andere Seite die Tür. */ hinge?: "from" | "to" };
export type Wall = { id: string; room: Room; dir: Dir; /** Die Linie, auf der sie steht, und von wo bis wo. */ at: number; from: number; to: number; outer: boolean; holes: Hole[] };
const across = (dir: Dir) => dir === "N" || dir === "S", BACK: Record<Dir, Dir> = { N: "S", S: "N", E: "W", W: "E" };
const lineOf = ({ rect }: Room, dir: Dir) => rect[{ N: 2, S: 3, W: 0, E: 1 }[dir]], spanOf = ({ rect }: Room, dir: Dir): readonly [number, number] => (across(dir) ? [rect[0], rect[1]] : [rect[2], rect[3]]);
const LOW = { fenster: 100, glas: 8, tuer: 0, haustuer: 0, gang: 0 }, TOP = { fenster: 404, glas: 430, tuer: 236, haustuer: 236, gang: 280 };
/** Eine Öffnung auf ihrer Linie, in Metern der Wohnung. */
const cut = (room: Room, { kind, side, from, to, low = LOW[kind], high = TOP[kind], bars = kind === "fenster" ? 1 : 0, hinge = "from" }: Opening, own: boolean): Hole => { const start = spanOf(room, side)[0]; return { kind, from: start + from, to: start + to, low, high, bars, ...(own && (kind === "tuer" || kind === "haustuer") && { hinge }) }; };
export function wallsOf(house: House = HOUSE): Wall[] {
  return house.rooms.flatMap((room) => (["N", "E", "S", "W"] as const).flatMap((dir) => {
    const at = lineOf(room, dir), [from, to] = spanOf(room, dir), beside = house.rooms.filter((one) => one.storey === room.storey && one !== room && Math.abs(lineOf(one, BACK[dir]) - at) < 0.01).map((one) => ({ one, span: spanOf(one, BACK[dir]) })).filter(({ span: [a, b] }) => Math.min(b, to) - Math.max(a, from) > 0.05);
    const cuts = [...new Set([from, to, ...beside.flatMap(({ span }) => span).filter((v) => v > from + 0.01 && v < to - 0.01)])].sort((a, b) => a - b), list: Wall[] = [];
    for (let n = 1; n < cuts.length; n += 1) {
      const [a, b] = [cuts[n - 1], cuts[n]], next = beside.find(({ span: [l, r] }) => l < (a + b) / 2 && r > (a + b) / 2)?.one; if (next && joined(room, next)) continue;
      const last = list.at(-1); if (last && last.to === a && last.outer === !next) last.to = b; else list.push({ id: `${room.name}:${dir}${list.length}`, room, dir, at, from: a, to: b, outer: !next, holes: [] });
    }
    const holes = [...room.openings.filter(({ side }) => side === dir).map((one) => cut(room, one, true)), ...beside.flatMap(({ one }) => one.openings.filter(({ side, kind }) => side === BACK[dir] && (kind === "tuer" || kind === "gang")).map((each) => cut(one, each, false)))];
    // Ein Fenster bleibt nur, wo es hinausgeht: Steht dort ein Zimmer, ist es zugemauert.
    for (const hole of holes) { const wall = list.find(({ from: a, to: b }) => hole.from > a - 0.01 && hole.to < b + 0.01); if (wall && (wall.outer || isPassage(hole))) wall.holes.push(hole); }
    for (const one of list) one.holes.sort((a, b) => a.from - b.from);
    return list;
  }));
}
/** Hier geht man hindurch. */
export const isPassage = ({ kind }: Hole) => kind === "tuer" || kind === "gang";
/** Was von einer Wand am Boden steht, ohne Türen und Durchgänge: links, rechts, hinten, vorn. */
export function footsOf({ dir, at, from, to, holes }: Wall): Rect[] { const list: Rect[] = []; let start = from; const put = (a: number, b: number) => void (b - a > 0.02 && list.push(across(dir) ? [a, b, at, at] : [at, at, a, b])); for (const hole of holes.filter(isPassage)) { put(start, hole.from); start = hole.to; } put(start, to); return list; }
/** Eine Scheibe: in welcher Ebene sie steht (0: quer, `at` ist z; 1: längs, `at` ist x), und darin links, rechts, unten, oben. */
export type Pane = { axis: 0 | 1; at: number; box: readonly [number, number, number, number]; /** Die Wand, in der sie sitzt. */ wall: string };
export const panesOf = (walls: readonly Wall[], room: Room): Pane[] => walls.filter((wall) => wall.room === room).flatMap(({ id, dir, at, holes }) => holes.filter(({ kind }) => kind === "fenster" || kind === "glas").flatMap(({ from, to, low, high, bars }) => { const wide = (to - from) / (bars + 1); return Array.from({ length: bars + 1 }, (_, n): Pane => ({ axis: across(dir) ? 0 : 1, at, wall: id, box: [from + n * wide + 0.04, from + (n + 1) * wide - 0.04, low / 100, high / 100] })); }));
/** Ein Fenster in der Rückwand, so wie es die Möbel davor brauchen: links, rechts, unten, oben, in Einheiten der Figur. */
export function windowOf(name: string): readonly [number, number, number, number] { const room = roomOf(name), one = cut(room, room.openings.find(({ side, kind }) => side === "N" && (kind === "fenster" || kind === "glas"))!, true), { x } = standOf(room); return [(one.from - x) * 100, (one.to - x) * 100, one.low, one.high]; }
/** Der Boden eines Zimmers. Oben fehlt darin das Loch für die Treppe. */
export function floorsOf(room: Room, house: House = HOUSE): Rect[] {
  const [x0, x1, z0, z1] = room.rect; if (room.storey === 0 || !climbs(house)) return [room.rect];
  const [a, b, c, d] = house.stairs!.rect, [l, r, t, u] = [Math.max(a, x0), Math.min(b, x1), Math.max(c, z0), Math.min(d, z1)]; if (r - l < 0.02 || u - t < 0.02) return [room.rect];
  return ([[x0, x1, z0, t], [x0, l, t, u], [r, x1, t, u], [x0, x1, u, z1]] as Rect[]).filter(([p, q, s, v]) => q - p > 0.01 && v - s > 0.01);
}

// --- Zwischen Zimmer und Wohnung ----------------------------------------------------------------------------
/** Vom Zimmer in die Wohnung, beides in Einheiten der Welt. */
export const standing = ({ x, z, yaw }: Stand): M4 => chain(move(x, 0, z), turn(0, yaw, 0));
export const fromRoom = (room: string, at: V3, stand = STANDS[room]): V3 => point(standing(stand), at);
/** Und zurück. */
export function inRoom(room: string, [x, y, z]: V3, stand = STANDS[room]): V3 { const dx = x - stand.x, dz = z - stand.z, s = Math.sin(stand.yaw), c = Math.cos(stand.yaw); return [c * dx - s * dz, y, s * dx + c * dz]; }
/** Ein Blick, vom Zimmer aus gesehen. */
export function rayInRoom(room: string, { from, way }: { from: V3; way: V3 }, stand = STANDS[room]): { from: V3; way: V3 } { return { from: inRoom(room, from, stand), way: inRoom(room, add(way, [stand.x, 0, stand.z]), stand) }; }
/** Dasselbe für Masse in Einheiten der Figur, so wie die Möbel gebaut sind. */
export const furniturePoint = (room: string, [x, y, z]: V3, stand = STANDS[room]): V3 => fromRoom(room, [x / 100, y / 100, z / 100], stand);
/** Ein Rechteck am Boden bleibt bei Vierteldrehungen eines: links, rechts, hinten, vorn. */
export function boxFromRoom(room: string, [l, r, b, f]: readonly [number, number, number, number], stand = STANDS[room]): [number, number, number, number] {
  const [p, q] = [furniturePoint(room, [l, 0, b], stand), furniturePoint(room, [r, 0, f], stand)];
  return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[2], q[2]), Math.max(p[2], q[2])];
}
