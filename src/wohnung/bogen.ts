import { canvas, type Atlas } from "@/wohnung/bilder";
import { brush, chance, drift, loop, type P2 } from "@/wohnung/pinsel";
import type { Slip } from "@/wohnung/vertrag";

/** Papier, Schrift und Farben für alles, was die Wohnung selbst malt: Tafeln, Schilder, Schirme. Die Zettel unten sind HTML (`components/zettel/`). */
export const INK = "#14131c", RED = "#ff4f33", PAPER = "#fffefb";
export const FONT = '"Schibsted Grotesk Variable", "Helvetica Neue", Arial, sans-serif';

/** Ein Viereck von Hand: fast gerade, nie ganz. */
function quad(c: CanvasRenderingContext2D, l: number, t: number, r: number, b: number, seed: number, wild = 2.4) {
  const off = (n: number) => (chance(seed * 3.7 + n) - 0.5) * 2 * wild;
  const corners: P2[] = [[l + off(1), t + off(2)], [r + off(3), t + off(4)], [r + off(5), b + off(6)], [l + off(7), b + off(8)]];
  c.beginPath();
  corners.forEach((from, n) => {
    const to = corners[(n + 1) % 4];
    for (let s = 0; s < 12; s += 1) {
      const k = s / 12, o = (drift(s * 0.5 + n * 9, seed) - 0.5) * wild;
      c.lineTo(from[0] + (to[0] - from[0]) * k + (n % 2 ? o : 0), from[1] + (to[1] - from[1]) * k + (n % 2 ? 0 : o));
    }
  });
  c.closePath();
}
/** Papier mit Kontur: unten und rechts dicker, als läge dort der Schatten. */
export function note(c: CanvasRenderingContext2D, l: number, t: number, r: number, b: number, seed: number, color = PAPER, thick = 6) {
  c.fillStyle = INK; quad(c, l, t, r, b, seed, 2); c.fill();
  c.fillStyle = color; quad(c, l + thick * 0.8, t + thick * 0.75, r - thick * 1.25, b - thick * 1.5, seed + 4, 2.2); c.fill();
}

type Words = { size: number; weight: number; color: string; /** So breit darf es werden. */ room?: number; /** So viel kleiner darf die Schrift dafür werden. */ shrink?: number; center?: boolean };
/** Schreibt eine Zeile. Passt sie nicht, wird sie erst kleiner und dann gekürzt. */
export function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, { size, weight, color, room = 0, shrink = 0.72, center = false }: Words) {
  c.fillStyle = color; c.textBaseline = "alphabetic"; c.textAlign = center ? "center" : "left"; c.letterSpacing = size > 40 ? "-1px" : "0px";
  let px = size;
  const set = () => { c.font = `${weight} ${px}px ${FONT}`; };
  set();
  while (room && c.measureText(text).width > room && px > size * shrink) { px -= 1; set(); }
  if (room && c.measureText(text).width > room) { while (text.length > 2 && c.measureText(`${text}…`).width > room) text = text.slice(0, -1); text = `${text.trimEnd()}…`; }
  c.fillText(text, x, y); c.textAlign = "left"; c.letterSpacing = "0px";
}
/** Teilt an Leerzeichen in höchstens so viele Zeilen. */
export function wrap(c: CanvasRenderingContext2D, text: string, room: number, font: string, most: number): string[] {
  c.font = font;
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (c.measureText(`${last} ${word}`).width <= room || lines.length === most)) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Das Bild allein, etwa auf dem Flug in den Korb. */
export function paintMotif({ picture, title }: Slip, atlas: Atlas) {
  const sheet = canvas(256, 256);
  atlas.draw(sheet.getContext("2d")!, picture, 128, 128, 236, title);
  return sheet;
}

/** Ein Ring um etwas herum, mit einem Zug. */
export const circle = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color = RED) => brush(c, loop(x, y, rx, ry), { width: 16, color, dry: 0.8 });
