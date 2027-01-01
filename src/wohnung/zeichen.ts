import { canvas, type Atlas } from "@/wohnung/bilder";
import { INK } from "@/wohnung/bogen";
import { brush, loop, type P2 } from "@/wohnung/pinsel";

/** Die Zeichen am Rand, mit dem Pinsel gezogen: zu Damon, zurück ins ganze Zimmer, und was sonst noch da ist. */
export type Sign = "naeher" | "raum" | "mehr";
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
  } else for (const [n, y] of [32, 66, 100].entries()) { brush(c, loop(24, y, 5, 5), { width: 9, color, seed: n + 2, dry: 1 }); pull(n * 3 + 5, 11, [46, y + 1], [80, y - 2], [114 - n * 9, y]); }
  return sheet;
}
export const ROOM_SIGNS = ["topf", "sonne", "laptop", "pad"] as const satisfies readonly Parameters<Atlas["draw"]>[1][];
export const ROOM_COLORS = ["#ffa24d", "#ffd23f", "#63d69a", "#ff7ad0"] as const;
