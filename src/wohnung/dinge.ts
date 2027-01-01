import type { V3 } from "@/figur3d/mathe";
import { ARCADE, BASKET, BEANBAG, BOARD, DINNER, EASEL, FRIDGE, GAMING_SEAT, OFFICE_SEAT, PLANT, READING_SEAT, ROOMS, SCREEN } from "@/wohnung/moebel";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { RoomName } from "@/wohnung/vertrag";
import type { BoardName } from "@/wohnung/worte";

/**
 * Was man in der Wohnung antippen kann, und was dann geschieht: eine Tafel
 * heranholen, Licht machen, oder Damon geht hin. Masse in Einheiten der Figur,
 * von der Mitte des Zimmers aus.
 */
export type Place = { /** Mitte der Unterkante. */ at: V3; wide: number; high: number };
export const BOARDS: Record<BoardName, Place & { room: RoomName; /** Wohin Damon dabei geht. */ spot: SpotName; /** Breiter als ein Telefon: Dann schiebt man. */ slides?: boolean }> = {
  fach: { room: "kueche", at: [FRIDGE.x + 6, FRIDGE.foot - 6, FRIDGE.front], wide: 132, high: 146, spot: "kuehlschrank" },
  liste: { room: "kueche", at: [FRIDGE.x + 4, 178, FRIDGE.front + 13.5], wide: 78, high: 104, spot: "kuehlschrank" },
  monatK: { room: "kueche", at: [306, 192, -492], wide: 94, high: 111, spot: "tisch" },
  monatH: { room: "heute", at: [-34, 49, -458], wide: 80, high: 94, spot: "fenster" },
  woche: { room: "arbeit", at: [BOARD.x, BOARD.y, BOARD.z], wide: BOARD.wide, high: BOARD.high, spot: "tafel", slides: true },
  schirm: { room: "gaming", at: [SCREEN.x, SCREEN.y, SCREEN.z + 3], wide: SCREEN.wide, high: SCREEN.high, spot: "platz" },
};

export type Deed = { board: BoardName } | { lamp: true } | { spot: SpotName } | { talk: true } | { plant: true } | { easel: true };
export type Thing = { word: string; l: number; r: number; b: number; t: number; z: number; /** Beim ersten Besuch zeigt ein Pinselring darauf. */ hint?: boolean; deed: Deed };

const board = (name: BoardName, word: string): Thing => { const { at: [x, y, z], wide, high } = BOARDS[name]; return { word, l: x - wide / 2, r: x + wide / 2, b: y, t: y + high, z, hint: true, deed: { board: name } }; };
const around = (word: string, [x, , z]: V3, wide: number, high: number, deed: Deed, hint = false): Thing => ({ word, l: x - wide / 2, r: x + wide / 2, b: 0, t: high, z, hint, deed });
export const THINGS: Record<RoomName, readonly Thing[]> = {
  kueche: [
    board("liste", "Einkaufszettel"), around("Kühlschrank", [FRIDGE.x, 0, FRIDGE.front], 126, 304, { board: "fach" }), around("Tisch", [DINNER[0], 0, DINNER[2] + 74], 130, 112, { spot: "tisch" }), board("monatK", "Kalender"),
    { word: "Herd", l: -140, r: -20, b: 62, t: 118, z: -430, hint: true, deed: { spot: "herd" } }, around("Korb", BASKET, 96, 78, { talk: true }),
  ],
  heute: [
    board("monatH", "Kalender"), { word: "Lampe", l: 164, r: 244, b: 246, t: 312, z: -342, deed: { lamp: true } }, around("Pflanze", PLANT, 110, 200, { plant: true }, true),
    { word: "Staffelei", l: EASEL[0] - 40, r: EASEL[0] + 40, b: 0, t: 184, z: EASEL[2], hint: true, deed: { easel: true } }, around("Sessel", READING_SEAT, 110, 110, { spot: "sessel" }, true), around("Sofa", [-244, 0, -392], 250, 90, { spot: "zeitung" }, true),
    { word: "Fenster", l: -389, r: 389, b: 110, t: 452, z: -500, deed: { spot: "fenster" } },
  ],
  arbeit: [
    board("woche", "Deine Woche"), { word: "Kaffeemaschine", l: 160, r: 236, b: 62, t: 122, z: -460, hint: true, deed: { spot: "kaffee" } }, { word: "Lampe", l: -240, r: -176, b: 128, t: 190, z: -208, deed: { lamp: true } },
    around("Schreibtisch", [OFFICE_SEAT[0], 0, -170], 300, 150, { talk: true }, true),
  ],
  gaming: [
    board("schirm", "Deine Serie"), around("Automat", ARCADE, 100, 204, { spot: "automat" }, true), around("Matte", [208, 0, -112], 190, 60, { spot: "matte" }, true), around("Sitzsack", BEANBAG, 124, 100, { spot: "sack" }), around("Spielstuhl", GAMING_SEAT, 110, 160, { spot: "platz" }),
  ],
};

/** Welches Ding trifft dieser Blick? Was deutlich weiter vorn steht, gewinnt; der Zettel am Kühlschrank gewinnt gegen den Kühlschrank. */
export function thingAt(room: RoomName, { from, way }: { from: V3; way: V3 }, slack = 6): Thing | null {
  const x0 = ROOMS[room] / 100;
  let best: Thing | null = null;
  for (const one of THINGS[room]) {
    const far = (one.z / 100 - from[2]) / way[2], x = (from[0] + way[0] * far - x0) * 100, y = (from[1] + way[1] * far) * 100;
    if (far <= 0 || x < one.l - slack || x > one.r + slack || y < one.b - slack || y > one.t + slack) continue;
    if (!best || (one.z > best.z + 60 && !("board" in best.deed && best.deed.board !== "fach"))) best = one;
  }
  return best;
}
