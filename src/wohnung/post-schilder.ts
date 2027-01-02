import { canvas } from "@/wohnung/bilder";
import { SHELF_SIGNS } from "@/wohnung/moebel-post";
import { brush, type P2 } from "@/wohnung/pinsel";

/** Die Namen an der Fächerwand, auf Papier gemalt: „Wichtig“ orange, der Rest weiss. Gemalt wird einmal, sie ändern sich nie. */
const SHARP = 9, INK = "#14131c";
export const paintShelfSigns = () => SHELF_SIGNS.map(({ text, at, wide, high, loud }) => {
  const sheet = canvas(Math.round(wide * SHARP), Math.round(high * SHARP)), c = sheet.getContext("2d")!, rim = SHARP * 0.7;
  c.fillStyle = INK; c.fillRect(0, 0, sheet.width, sheet.height);
  c.fillStyle = loud ? "#f0a13c" : "#fffdf6"; c.fillRect(rim, rim, sheet.width - 2 * rim, sheet.height - 2 * rim);
  c.fillStyle = INK; c.textAlign = "center"; c.textBaseline = "middle";
  let size = high * SHARP * 0.66; const font = () => { c.font = `800 ${size}px "Schibsted Grotesk Variable", sans-serif`; }; font();
  const room = sheet.width - 5 * rim, long = c.measureText(text).width; if (long > room) { size *= room / long; font(); }
  c.fillText(text, sheet.width / 2, sheet.height * 0.53);
  return { at, wide, high, sheet };
});

/** Das Zeichen des Zimmers in der Leiste: ein senfgelber Umschlag, aus dem ein Brief schaut. `size` ist die längere Seite. */
export function paintLetterSign(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const shape = (color: string, ...line: P2[]) => { c.fillStyle = color; c.beginPath(); line.forEach(([a, b], n) => (n ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fill(); };
  const ink = (width: number, seed: number, ...line: P2[]) => brush(c, line, { width, color: INK, seed, dry: 1 });
  const body = "#f4bd45", dark = "#d08f2b", light = "#ffd877", l: P2 = [-65, -16], r: P2 = [66, -18], low: P2 = [67, 50], left: P2 = [-64, 52], tip: P2 = [1, 20];
  c.save(); c.translate(x, y + 6); c.rotate(-0.04); c.scale(size / 140, size / 140);
  shape("rgb(20 19 28 / .34)", [-56, 56], [75, 54], [74, -8], [60, -16], [60, 46], [-58, 48]);
  shape("#b9781f", [-64, -18], [0, -66], [66, -20], [66, 20], [-64, 20]); ink(5.4, 3, [-64, -16], [-1, -64], [66, -18]);
  shape("#fffdf4", [-48, -52], [47, -54], [48, 24], [-47, 24]); shape("#d5dbe6", [37, -52], [47, -54], [48, 24], [38, 24]);
  ink(4.6, 5, [-47, 20], [-48, -52], [47, -54], [48, 20]); ink(5, 7, [-34, -36], [20, -37]); ink(5, 9, [-34, -21], [28, -22]);
  shape(body, l, tip, r, low, left); shape(dark, left, [2, 11], low); shape(light, [-63, 50], [1, 18], [66, 48]); shape(dark, low, [66, 0], [57, 8], [58, 43], [-62, 44], left);
  ink(4.6, 11, l, tip, r); ink(3.8, 13, [-63, 50], [-16, 14]); ink(3.8, 15, [66, 48], [18, 13]); ink(5.8, 17, r, low); ink(6, 19, low, left); ink(5.4, 21, left, l);
  c.restore();
}
