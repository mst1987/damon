import { canvas, type Atlas } from "@/wohnung/bilder";
import { brush, chance, drift, loop, type P2 } from "@/wohnung/pinsel";
import type { Slip } from "@/wohnung/vertrag";

/**
 * Was auf den Bögen steht. Jeder hat zwei Lagen: das Papier mit der Schrift, und
 * davor schwebend das Bild. Auf der Leinwand liegen sie nebeneinander.
 */
export const SHEET = { w: 660, h: 330, l: 12, t: 92, r: 648, b: 318 };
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

export type SlipLook = { strike?: readonly P2[]; held?: boolean; seed: number; /** Steht statt der grossen Zeile da, solange man den Zettel durch den Tag zieht. */ head?: string };

/** Malt einen Zettel. Das Blatt ist doppelt so breit wie eine Lage. */
export function paintSlip(sheet: HTMLCanvasElement, slip: Slip, { strike, held = false, seed, head = slip.head }: SlipLook, atlas: Atlas) {
  const c = sheet.getContext("2d")!, { w, h, l, t, r, b } = SHEET, { done } = slip;
  c.clearRect(0, 0, w * 2, h);
  note(c, l, t, r, b, seed, held ? "#fff3d1" : PAPER);
  // Ein breiter Zug in der Farbe der Sache, davor schwebt ihr Bild.
  const middle = (t + b) / 2, right = r - 112, x = l + 30, room = right - 92 - x;
  c.save(); quad(c, l + 6, t + 6, r - 9, b - 10, seed + 4, 1); c.clip();
  brush(c, [[right - 100, middle + 34], [right, middle + 20], [r + 30, middle + 2]], { width: 118, color: slip.tone, seed: seed + 2, dry: 0.82, alpha: done ? 0.35 : 1 });
  c.restore();
  const ink = done ? "#8b8d98" : INK, soft = done ? "#a3a5ae" : "#565a6b";
  if (head) { write(c, head, x, t + 60, { size: 56, weight: 800, color: slip.late && !done ? "#c8371f" : ink, room, shrink: 0.5 }); write(c, slip.title, x, t + 108, { size: 44, weight: 750, color: ink, room }); }
  else { const lines = wrap(c, slip.title, room, `780 46px ${FONT}`, 2); lines.forEach((line, n) => write(c, line, x, t + (lines.length > 1 ? 58 : 82) + n * 50, { size: 46, weight: 780, color: ink, room })); }
  if (slip.dots) {
    const due = slip.dots.filter((dot) => dot !== "frei").length, box = 40;
    let at = x + 1;
    for (const [n, dot] of slip.dots.entries()) {
      if (dot === "frei") continue;
      const size = Math.min(box, (room - (due - 1) * 7) / due);
      c.fillStyle = INK; quad(c, at, t + 142, at + size, t + 176, seed + n, 1); c.fill();
      c.fillStyle = dot === "geschafft" ? slip.tone : PAPER; quad(c, at + 3.5, t + 145.5, at + size - 3.5, t + 172, seed + n + 3, 0.6); c.fill();
      at += size + 7;
    }
  } else if (slip.note) write(c, slip.note, x, t + 174, { size: 31, weight: 600, color: soft, room });

  // Die vordere Lage
  c.save(); c.translate(w, 0);
  c.globalAlpha = done ? 0.5 : 1; atlas.draw(c, slip.picture, right + 4, middle - 34, 208, slip.title); c.globalAlpha = 1;
  if (strike && strike.length > 1) {
    c.beginPath(); c.rect(0, 0, w, h); c.clip();
    brush(c, strike.map(([u, v]): P2 => [u * w, v * h]), { width: 46, color: RED, seed: seed + 11, dry: 0.72, press: (k) => 0.75 + 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
  }
  c.restore();
}

/** Das Bild allein, etwa auf dem Flug in den Korb. */
export function paintMotif({ picture, title }: Slip, atlas: Atlas) {
  const sheet = canvas(256, 256);
  atlas.draw(sheet.getContext("2d")!, picture, 128, 128, 236, title);
  return sheet;
}

/** Ein Ring um etwas herum, mit einem Zug. */
export const circle = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color = RED) => brush(c, loop(x, y, rx, ry), { width: 16, color, dry: 0.8 });
