import { rgb } from "@/figur3d/formen";
import { buildHome, ROOM, ROOMS, WINDOWS, type RoomName } from "@/wohnung/moebel";
import type { Plan, RoomLook } from "@/wohnung/welt";

/** Die Zimmer, wie die Zeichnung sie braucht: Körper, Boden und Fenster, in Einheiten der Welt. */
export const PLAN: Plan = { half: ROOM.half / 100, wall: ROOM.back / 100, front: 13 };
const FLOORS: Record<RoomName, { floor: readonly [string, string]; tiles: number; dim?: number }> = {
  kueche: { floor: ["#fff1de", "#ffdcb4"], tiles: 1 },
  heute: { floor: ["#f2f8fd", "#d3e6f4"], tiles: 0 },
  arbeit: { floor: ["#f0f2d6", "#cfdcab"], tiles: 0 },
  gaming: { floor: ["#6a56cc", "#4b3aa6"], tiles: 0, dim: 0.94 },
};
/** So weit reicht der Boden nach vorn, wenn man von oben schaut. */
export const EDGE = 1.3;
export const ORDER: readonly RoomName[] = ["kueche", "heute", "arbeit", "gaming"];
export const buildRooms = (): RoomLook[] => ORDER.map((name) => ({
  ...buildHome(name, EDGE * 100), x: ROOMS[name] / 100, floor: [rgb(FLOORS[name].floor[0]), rgb(FLOORS[name].floor[1])], tiles: FLOORS[name].tiles, dim: FLOORS[name].dim,
  panes: WINDOWS.filter(([l, r]) => Math.abs((l + r) / 2 - ROOMS[name]) < ROOM.half).map(([l, r, b, t]) => [l / 100, r / 100, b / 100, t / 100] as const),
}));
