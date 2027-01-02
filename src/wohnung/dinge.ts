import type { V3 } from "@/figur3d/mathe";
import { boxInGroup, fromRoom, HOUSE, inRoom, rayInRoom, STANDS, wallsOf, windowOf } from "@/wohnung/lageplan";
import { BAG, BEANBAG, BOARD, DINNER, EASEL, FRIDGE, MAT, NOOK, OFFICE_SEAT, PC_CHAIR, PLANT, READING_SEAT, SCREEN, TV } from "@/wohnung/moebel";
import { MENU } from "@/wohnung/essensplan-tafel";
import { cellBox } from "@/wohnung/moebel-hobby";
import { POST } from "@/wohnung/moebel-post";
import { PROJEKTE } from "@/wohnung/moebel-projekte";
import { hitBox } from "@/wohnung/oben";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { MealPlace, RoomName } from "@/wohnung/vertrag";
import type { WorkPlace } from "@/wohnung/werktisch";
import type { BoardName } from "@/wohnung/worte";

/**
 * Was man in der Wohnung antippen kann, und was dann geschieht: eine Tafel
 * heranholen, Licht machen, oder Damon geht hin. Masse in Einheiten der Figur,
 * von dem Punkt aus, um den das Zimmer gebaut ist; an Möbeln, die man umstellen
 * kann, von ihrer Gruppe aus (`lageplan.ts`).
 */
export type Place = { /** Mitte der Unterkante. */ at: V3; wide: number; high: number };
export const BOARDS: Record<BoardName, Place & { room: RoomName; /** Wohin Damon dabei geht. */ spot: SpotName; /** Breiter als ein Telefon: Dann schiebt man. */ slides?: boolean }> = {
  fach: { room: "kueche", at: [FRIDGE.x + 6, FRIDGE.foot - 6, FRIDGE.front], wide: 132, high: 146, spot: "kuehlschrank" },
  liste: { room: "kueche", at: [FRIDGE.x + 4, 178, FRIDGE.front + 13.5], wide: 78, high: 104, spot: "kuehlschrank" },
  // Der eine Kalender für beide Räume: Er hängt dort, wo Küche und Wohnzimmer ineinander übergehen.
  monatK: { room: "kueche", at: [327, 181, -492], wide: 127, high: 150, spot: "tisch" },
  woche: { room: "arbeit", at: [BOARD.x, BOARD.y, BOARD.z], wide: BOARD.wide, high: BOARD.high, spot: "tafel", slides: true },
  schirm: { room: "gaming", at: [SCREEN.x, SCREEN.y, SCREEN.z + 3], wide: SCREEN.wide, high: SCREEN.high, spot: "platz" },
};

export type Deed = { board: BoardName } | { lamp: true } | { spot: SpotName } | { talk: true } | { plant: true } | { easel: true } | { shop: true } | { post: true } | /** Zum grossen Schirm im Projektzimmer, oder zu einem der zwei darüber. */ { work: WorkPlace } | { meals: MealPlace } | { football: true };
export type Thing = { word: string; l: number; r: number; b: number; t: number; /** Seine Vorderseite, und wie tief es dahinter ist. */ z: number; deep?: number; deed: Deed; /** Das Zimmer, wenn es keines aus der Leiste ist. */ room?: string; /** Es steht nebenan: Ein Zeichen trägt es nur, wenn man es selbst sieht. */ next?: true };

const board = (name: BoardName, word: string): Thing => { const { at: [x, y, z], wide, high } = BOARDS[name]; return { word, l: x - wide / 2, r: x + wide / 2, b: y, t: y + high, z, deed: { board: name } }; };
/** Ohne Wand dazwischen sieht man ein Ding auch aus dem Zimmer daneben, und kann es dort genauso antippen. */
const seenFrom = (room: RoomName, from: RoomName, one: Thing): Thing => { const dx = (STANDS[from].x - STANDS[room].x) * 100, dz = (STANDS[from].z - STANDS[room].z) * 100; return { ...one, l: one.l + dx, r: one.r + dx, z: one.z + dz, next: true }; };
/** Steht Damon zwischen uns und dieser Tafel, geht er hierhin, zur näheren Seite. `at` und der neue Platz sind Orte in der Wohnung. */
export function wayClear(name: BoardName, at: V3): V3 | null {
  const { room, at: [bx, , bz], wide } = BOARDS[name], [x, , z] = inRoom(room, at), off = x * 100 - bx, need = wide / 2 + 62, far = z * 100 - bz;
  return Math.abs(off) >= need || far < 0 || far > 560 ? null : fromRoom(room, [(bx + (off < 0 ? -1 : 1) * (need + 30)) / 100, 0, z]);
}
const around = (word: string, [x, , z]: V3, wide: number, high: number, deed: Deed): Thing => ({ word, l: x - wide / 2, r: x + wide / 2, b: 0, t: high, z, deed });
/** Dasselbe für ein Rechteck am Boden: links, rechts, hinten, vorn. */
const inBox = (word: string, [l, r, back, front]: readonly [number, number, number, number], b: number, t: number, deed: Deed): Thing => ({ word, l, r, b, t, z: front, deep: front - back, deed }), VIEW = windowOf("heute");
export const THINGS: Record<RoomName, readonly Thing[]> = {
  kueche: [
    board("liste", "Einkaufszettel"), { ...around("Essensplan", MENU.at, MENU.wide, MENU.at[1] + MENU.high, { meals: { view: "woche" } }), b: MENU.at[1], deep: 4 }, around("Kühlschrank", [FRIDGE.x, 0, FRIDGE.front], 126, 304, { board: "fach" }), around("Tisch", [DINNER[0], 0, DINNER[2] + 74], 130, 112, { spot: "tisch" }), board("monatK", "Kalender"),
    { word: "Herd", l: -140, r: -20, b: 62, t: 118, z: -430, deed: { spot: "herd" } }, { word: "Einkaufstasche", l: BAG[0] - 27, r: BAG[0] + 27, b: BAG[1], t: BAG[1] + 74, z: BAG[2] + 15, deep: 30, deed: { shop: true } },
  ],
  heute: [
    seenFrom("heute", "kueche", board("monatK", "Kalender")), inBox("Lampe", boxInGroup("leseecke", [NOOK.shade[0] - 40, NOOK.shade[0] + 40, NOOK.shade[2] - 30, NOOK.shade[2] + 4]), 246, 312, { lamp: true }), around("Pflanze", PLANT, 110, 200, { plant: true }),
    { word: "Staffelei", l: EASEL[0] - 40, r: EASEL[0] + 40, b: 0, t: 184, z: EASEL[2], deed: { easel: true } }, around("Sessel", READING_SEAT, 110, 110, { spot: "sessel" }), inBox("Sofa", boxInGroup("couch", [-424, -58, -441, -347]), 0, 90, { spot: "zeitung" }), inBox("Fernseher", boxInGroup("fernseher", [-90, 90, 0, 48]), 8, 142, { spot: "fernseher" }),
    { word: "Fenster", l: VIEW[0], r: VIEW[1], b: 110, t: VIEW[3], z: -500, deed: { spot: "fenster" } },
  ],
  arbeit: [
    board("woche", "Deine Arbeit"), { word: "Kaffeemaschine", l: 160, r: 236, b: 62, t: 122, z: -460, deed: { spot: "kaffee" } }, { word: "Lampe", l: -252, r: -186, b: 130, t: 170, z: -204, deed: { lamp: true } },
    around("Schreibtisch", [OFFICE_SEAT[0], 0, -170], 300, 150, { talk: true }),
  ],
  post: POST.things, projekte: PROJEKTE.things,
  gaming: [
    board("schirm", "Deine Serie"), { word: "Ball", ...cellBox("ball"), deed: { football: true } }, { word: "Freies Fach", ...cellBox("frei"), deed: { spot: "regal" } }, around("Matte", MAT, 190, 60, { spot: "matte" }), around("Sitzsack", BEANBAG, 124, 100, { spot: "sack" }), around("Fernseher", TV.at, 130, 108, { spot: "sack" }), around("Spielstuhl", PC_CHAIR, 90, 120, { spot: "platz" }),
  ],
};

/** Was in den Zimmern ohne Knopf steht: die Haustür. Dahinter liegt der Laden. Zu erreichen ist sie von oben. */
export const BEYOND: readonly Thing[] = wallsOf(HOUSE).flatMap(({ room: { name }, at, holes }) => holes.filter(({ kind }) => kind === "haustuer").map(({ from, to }): Thing => { const [[l, , z], [r]] = [inRoom(name, [from, 0, at]), inRoom(name, [to, 0, at])]; return { word: "Haustür", l: l * 100, r: r * 100, b: 0, t: 112, z: z * 100, deep: 24, deed: { shop: true }, room: name }; }));
export const thingsIn = (room: string): readonly Thing[] => (Object.hasOwn(THINGS, room) ? THINGS[room as RoomName] : BEYOND.filter((one) => one.room === room));

/** Von schräg oben zählt der ganze Körper eines Dings, nicht nur seine Vorderseite. Das Nächste gewinnt, das Fenster nur, wenn sonst nichts da ist. */
export const thingBelow = (room: string, ray: { from: V3; way: V3 }, slack = 5): Thing | null => nearestBelow(room, ray, slack)?.one ?? null;
/** Mit der Entfernung dazu: So lässt sich vergleichen, was in zwei Zimmern steht. */
export function nearestBelow(room: string, ray: { from: V3; way: V3 }, slack = 5): { one: Thing; far: number } | null {
  const own = rayInRoom(room, ray); let best: { one: Thing; far: number } | null = null;
  for (const one of thingsIn(room)) {
    const flat = one.word === "Fenster" || ("board" in one.deed && one.deed.board !== "fach"), far = hitBox(own, [(one.l - slack) / 100, Math.max(0, one.b - slack) / 100, (one.z - (flat ? 4 : (one.deep ?? 70))) / 100], [(one.r + slack) / 100, (one.t + slack) / 100, (one.z + (flat ? 2 : 8)) / 100]);
    if (far !== null && (!best || far < best.far)) best = { one, far };
  }
  return best;
}
/** Welches Ding trifft dieser Blick? Was deutlich weiter vorn steht, gewinnt; der Zettel am Kühlschrank gewinnt gegen den Kühlschrank. */
export function thingAt(room: string, ray: { from: V3; way: V3 }, slack = 6): Thing | null {
  const { from, way } = rayInRoom(room, ray);
  let best: Thing | null = null;
  for (const one of thingsIn(room)) {
    const far = (one.z / 100 - from[2]) / way[2], x = (from[0] + way[0] * far) * 100, y = (from[1] + way[1] * far) * 100;
    if (far <= 0 || x < one.l - slack || x > one.r + slack || y < one.b - slack || y > one.t + slack) continue;
    if (!best || (one.z > best.z + 60 && !("board" in best.deed && best.deed.board !== "fach"))) best = one;
  }
  return best;
}
