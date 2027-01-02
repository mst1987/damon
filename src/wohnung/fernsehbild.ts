import { broadcastLine, coloursOf, type Broadcast } from "@/lib/spieltag";
import type { Club } from "@/lib/fussball-regeln";
import { INK, write } from "@/wohnung/bogen";
import { DYE } from "@/wohnung/schal";

/**
 * Was vom Lieblingsverein auf dem Fernseher im Hobbyraum steht: oben, was
 * gerade ist, in der Mitte gross der Stand oder die Anstosszeit, darunter die
 * Vereine mit ihren Farben. Ruhig und ohne Wappen; die gehören den Vereinen.
 */
const W = 960, GROUND = "#1c1a33", HEAD: Record<Broadcast["state"], readonly [ground: string, text: string]> = { next: ["#2f7d58", "#ffffff"], soon: ["#ffd23f", INK], live: ["#ffd23f", INK], over: ["#3a3568", "#ffffff"] };

export function paintBroadcast(sheet: HTMLCanvasElement, show: Broadcast) {
  const c = sheet.getContext("2d")!, k = sheet.width / W, h = sheet.height / k, [ground, text] = HEAD[show.state]; c.setTransform(k, 0, 0, k, 0, 0);
  const fill = (color: string, x: number, y: number, wide: number, high: number) => { c.fillStyle = color; c.fillRect(x, y, wide, high); };
  fill(GROUND, 0, 0, W, h); fill(ground, 0, 0, W, 100);
  write(c, show.head, W / 2, 70, { size: 58, weight: 800, color: text, room: W - 60, center: true });
  write(c, show.score ? `${show.score.home}:${show.score.away}` : show.when || "–:–", W / 2, show.score ? 300 : 284, { size: show.score ? 220 : 180, weight: 850, color: "#ffffff", room: W - 80, shrink: 0.5, center: true });
  const club = ({ id, short }: Club, left: boolean) => {
    const dyes = coloursOf(id) ?? ["weiss"], x = left ? 44 : W - 44 - 54, y = h - 104;
    fill("#0d0c18", x - 5, y - 5, 64, 80); dyes.forEach((dye, n) => fill(DYE[dye], x + (n * 54) / dyes.length, y, 54 / dyes.length + 0.5, 70));
    // Rechts endet der Name an der Fahne.
    c.font = `800 62px "Schibsted Grotesk Variable", sans-serif`; const long = Math.min(330, c.measureText(short).width);
    write(c, short, left ? x + 78 : x - 24 - long, y + 57, { size: 62, weight: 800, color: "#ffffff", room: 332 });
  };
  club(show.home, true); club(show.away, false);
}
/** Ändert sich das nicht, muss auch nichts neu gemalt werden. */
export const broadcastKey = (show: Broadcast): string => `${show.head} ${broadcastLine(show)}`;
