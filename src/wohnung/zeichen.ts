import { canvas } from "@/wohnung/bilder";
import { INK } from "@/wohnung/bogen";
import { brush, loop, type P2 } from "@/wohnung/pinsel";
import type { RoomSign } from "@/wohnung/tafeln";
import type { RoomName } from "@/wohnung/vertrag";

/** Die Zeichen am Rand, mit dem Pinsel gezogen: zu Damon, zurück ins ganze Zimmer, die ganze Wohnung, eine Treppe höher, und was sonst noch da ist. */
export type Sign = "naeher" | "raum" | "oben" | "wohnung" | "hinauf" | "hinunter" | "mehr";
export function paintTool(sign: Sign, color = INK) {
  const sheet = canvas(132, 132), c = sheet.getContext("2d")!, pull = (seed: number, width: number, ...line: P2[]) => brush(c, line, { width, color, seed, dry: 0.92 });
  if (sign === "naeher") {
    // Sein Kopf: Schirm, Hörner, das Gesicht
    brush(c, loop(66, 74, 44, 36), { width: 9, color, seed: 4, dry: 0.94 });
    pull(7, 11, [32, 46], [25, 30], [32, 15]); pull(9, 11, [100, 46], [107, 30], [100, 15]); pull(3, 8, [46, 62], [60, 73], [46, 85]); pull(5, 11, [83, 62], [83, 85]);
  } else if (sign === "raum") {
    // Ein Zimmer: hinten die Wand, vorn der Boden
    pull(3, 9, [20, 24], [112, 22]); pull(5, 9, [112, 22], [113, 108]); pull(7, 9, [113, 110], [18, 111]); pull(9, 9, [20, 110], [20, 22]);
    pull(11, 6, [22, 25], [44, 44], [88, 43], [111, 24]); pull(13, 6, [45, 45], [45, 84], [87, 84], [88, 44]); pull(15, 6, [44, 85], [20, 109]); pull(17, 6, [88, 85], [112, 108]);
  } else if (sign === "oben") {
    // Ein aufgeschnittenes Haus, von schräg oben: der Boden als Raute, hinten zwei Wände
    pull(3, 9, [12, 74], [66, 104]); pull(5, 9, [66, 104], [120, 74]); pull(7, 9, [12, 76], [13, 40]); pull(9, 9, [120, 74], [119, 40]); pull(11, 9, [13, 40], [66, 14]); pull(13, 9, [66, 14], [119, 40]); pull(15, 6, [66, 15], [66, 50]); pull(17, 6, [66, 50], [14, 75]); pull(19, 6, [66, 50], [118, 74]);
  } else if (sign === "wohnung") {
    // Ein Grundriss: aussen herum die Wände, innen die Zimmer mit offenen Durchgängen
    pull(3, 10, [15, 20], [117, 19]); pull(5, 10, [117, 19], [117, 112]); pull(7, 10, [117, 113], [16, 113]); pull(9, 10, [16, 113], [15, 20]);
    pull(11, 7, [16, 62], [36, 62]); pull(13, 7, [56, 62], [80, 61]); pull(15, 7, [100, 61], [116, 61]); pull(17, 7, [58, 20], [58, 42]); pull(19, 7, [75, 80], [75, 112]);
  } else if (sign === "hinauf" || sign === "hinunter") {
    // Eine Treppe von der Seite, mit einem Pfeil in ihre Richtung
    pull(3, 9, [14, 112], [40, 112], [40, 88], [66, 88], [66, 64], [92, 64], [92, 40], [118, 40]);
    const [a, b] = sign === "hinauf" ? [[20, 66], [56, 30]] as const : [[56, 30], [20, 66]] as const, s = sign === "hinauf" ? 1 : -1; pull(5, 9, [...a], [...b]); pull(7, 9, [b[0] - 20 * s, b[1]], [...b], [b[0], b[1] + 20 * s]);
  } else for (const [n, y] of [32, 66, 100].entries()) { brush(c, loop(24, y, 5, 5), { width: 9, color, seed: n + 2, dry: 1 }); pull(n * 3 + 5, 11, [46, y + 1], [80, y - 2], [114 - n * 9, y]); }
  return sheet;
}
/** Das Zeichen jedes Zimmers in der Leiste, und seine Farbe. */
export const ROOM_SIGNS: Record<RoomName, RoomSign> = { kueche: "topf", heute: "sonne", arbeit: "laptop", gaming: "pad", post: "brief", projekte: "schirm" };
export const ROOM_COLORS: Record<RoomName, string> = { kueche: "#ffa24d", heute: "#ffd23f", arbeit: "#63d69a", gaming: "#ff7ad0", post: "#8cc4f2", projekte: "#9fb4cc" };
