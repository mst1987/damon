import { canvas, rimmed, type Atlas } from "@/wohnung/bilder";
import { FONT, INK, note, PAPER, wrap, write } from "@/wohnung/bogen";
import { seam } from "@/wohnung/laden-regeln";
import { brush, type P2 } from "@/wohnung/pinsel";
import type { Slip } from "@/wohnung/vertrag";

/** Was im Laden gemalt wird: jede Ware mit ihrem Schild auf einem Bild, die Schilder der Abteilungen, der Schatten am Boden. */

/** Ein Bild je Ware: oben die Sache, unten ihr Schild. `tag` ist, wo das Schild anfängt. */
export const GOOD = { w: 300, h: 404, tag: 258, size: 250 };
const DONE = "#1f8a5f";

/** Nur der Umriss: Der Platz ist leer, die Sache liegt im Wagen. */
function outline(atlas: Atlas, { picture, title }: Slip, size: number, tint: string) {
  const sheet = canvas(size + 8, size + 8), c = sheet.getContext("2d")!;
  atlas.draw(c, picture, size / 2 + 4, size / 2 + 4, size, title); c.globalCompositeOperation = "source-in"; c.fillStyle = tint; c.fillRect(0, 0, size + 8, size + 8);
  return sheet;
}
/** Ein Wort, das nicht in die Zeile passt, wird getrennt: am liebsten, wo zwei Wörter zusammenstossen, und nur `rough` auch mittendrin. */
function fitted(c: CanvasRenderingContext2D, text: string, room: number, rough: boolean): string | null {
  const fits = (word: string) => c.measureText(word).width <= room;
  let fine = true;
  const words = text.split(" ").flatMap((word) => {
    const parts: string[] = []; let rest = word;
    while (!fits(rest) && rest.length > 4) {
      const [first, last] = seam(rest); if (last && fits(first)) { parts.push(first); rest = last; continue; }
      fine = false; let n = rest.length - 1; while (n > 3 && !fits(`${rest.slice(0, n)}-`)) n -= 1; if (rest.length - n < 3) n = rest.length - 3; parts.push(`${rest.slice(0, n)}-`); rest = rest.slice(n);
    }
    return [...parts, rest];
  });
  return fine || rough ? words.join(" ") : null;
}
/** So gross wie möglich, erst in einer Zeile, dann in zweien oder dreien. Was auch klein nicht passt, kürzt `write`. */
function lay(c: CanvasRenderingContext2D, title: string, room: number, weight: number, ways: readonly (readonly [size: number, most: number])[]): { lines: string[]; size: number } {
  for (const [n, [size, most]] of ways.entries()) {
    const font = `${weight} ${size}px ${FONT}`; c.font = font; c.letterSpacing = "0px"; const last = n === ways.length - 1, text = most === 1 ? title : fitted(c, title, room, last); if (text === null) continue;
    const lines = wrap(c, text, room, font, most); if (last || lines.every((line) => c.measureText(line).width <= room)) return { lines, size };
  }
  return { lines: [title], size: 40 };
}
/** Gross steht, wie viel; darunter, was. Ohne Menge steht der Name allein da. */
function paintTag(c: CanvasRenderingContext2D, { title, head }: Slip, top: number, w: number, h: number, seed: number, taken: boolean) {
  note(c, 4, top, w - 3, top + h - 3, seed, taken ? "#e6e4ea" : PAPER, 6);
  const color = taken ? "#7d7a88" : INK, x = 18, room = w - 36 - (taken ? 46 : 0), weight = head ? 700 : 810;
  const { lines, size } = lay(c, title, room, weight, head ? [[43, 1], [37, 1], [33, 1], [33, 2], [29, 2], [27, 3]] : [[50, 1], [44, 1], [38, 1], [41, 2], [35, 2], [31, 3], [28, 3]]);
  // Menge und Name stehen zusammen in der Mitte des Schilds.
  const step = size * 1.07, big = !head ? 0 : lines.length === 1 ? 52 : lines.length === 2 ? 42 : 34, gap = big ? big * 0.25 : 0, tall = big * 0.74 + gap + step * (lines.length - 1) + size * 0.74; let y = top + (h - 4 - tall) / 2;
  if (big) { y += big * 0.74; write(c, head, x, y, { size: big, weight: 850, color, room, shrink: 0.6 }); y += gap; }
  y += size * 0.74; for (const line of lines) { write(c, line, x, y, { size, weight, color, room, shrink: 0.9 }); y += step; }
  if (taken) { const y = top + h * 0.5; brush(c, [[w - 62, y], [w - 46, y + 24]], { width: 13, color: DONE, seed, dry: 1 }); brush(c, [[w - 47, y + 26], [w - 34, y - 4], [w - 15, y - 34]], { width: 14, color: DONE, seed: seed + 1, dry: 1 }); }
}
export function paintGood(sheet: HTMLCanvasElement, slip: Slip, atlas: Atlas, seed: number, taken: boolean) {
  const c = sheet.getContext("2d")!, { w, h, tag, size } = GOOD; c.clearRect(0, 0, w, h);
  if (taken) { const gone = outline(atlas, slip, size, "#3a4f78"); c.globalAlpha = 0.26; c.drawImage(gone, w / 2 - size / 2 - 4, tag - size - 2); c.globalAlpha = 1; }
  else { const shade = outline(atlas, slip, size, INK); c.globalAlpha = 0.2; c.drawImage(shade, w / 2 - size / 2 + 8, tag - size); c.globalAlpha = 1; atlas.draw(c, slip.picture, w / 2, tag - size / 2 + 6, size, slip.title); }
  paintTag(c, slip, tag, w, h - tag, seed, taken);
}
/** Nur die Sache, für den Flug in den Wagen und darin. */
export function paintLoose({ picture, title }: Slip, atlas: Atlas) { const sheet = canvas(176, 176); atlas.draw(sheet.getContext("2d")!, picture, 88, 88, 164, title); return sheet; }

export const PLATE = { w: 540, h: 108 };
/** Das Schild einer Abteilung, mit dem, was dort noch fehlt. Ist alles da, steht ein Haken. */
export function paintPlate(sheet: HTMLCanvasElement, text: string, left: number | null, seed: number) {
  const c = sheet.getContext("2d")!, { w, h } = PLATE; c.clearRect(0, 0, w, h); note(c, 4, 4, w - 3, h - 3, seed, left === 0 ? "#e6e4ea" : PAPER, 7);
  const color = left === 0 ? "#6d6a78" : INK;
  if (left === null) { write(c, text, w / 2, h * 0.5 + 21, { size: 62, weight: 850, color, room: w - 48, center: true }); return; }
  write(c, text, 26, h * 0.5 + 20, { size: 62, weight: 830, color, room: w - 148, shrink: 0.58 });
  if (left > 0) { brush(c, [[w - 106, h * 0.52], [w - 24, h * 0.5]], { width: h * 0.66, color: "#ffd23f", seed: seed + 3, dry: 0.95 }); write(c, String(left), w - 64, h * 0.5 + 22, { size: 62, weight: 860, color: INK, center: true }); }
  else { brush(c, [[w - 96, 50], [w - 74, 76]], { width: 16, color: DONE, seed, dry: 1 }); brush(c, [[w - 75, 79], [w - 56, 48], [w - 30, 20]], { width: 17, color: DONE, seed: seed + 1, dry: 1 }); }
}
/** Der Zettel am Griff des Wagens. */
export const LABEL = { w: 330, h: 92 };
export function paintLabel(sheet: HTMLCanvasElement, count: number) { const c = sheet.getContext("2d")!, { w, h } = LABEL; c.clearRect(0, 0, w, h); note(c, 4, 4, w - 3, h - 3, 8, PAPER, 6); write(c, count === 0 ? "Noch leer" : `${count} im Wagen`, w / 2, h * 0.5 + 17, { size: 50, weight: 830, color: INK, room: w - 34, center: true }); }

/** Ein Schatten am Boden: eine Fläche mit harter, leicht unruhiger Kante. */
export function shadow(square: boolean): HTMLCanvasElement {
  const sheet = canvas(128, 128), c = sheet.getContext("2d")!; c.fillStyle = "rgba(38,46,78,.26)"; c.beginPath();
  for (let n = 0; n < 60; n += 1) { const a = (n / 60) * Math.PI * 2, r = 58 + 2.4 * Math.sin(a * 5 + 1) + 1.6 * Math.sin(a * 11), e = square ? 0.34 : 1, x = 64 + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e * r, y = 64 + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e * r; if (n) c.lineTo(x, y); else c.moveTo(x, y); }
  c.fill(); return sheet;
}
/** Die Stangen, an denen die Schilder hängen. */
export function rod(): HTMLCanvasElement { const sheet = canvas(8, 8), c = sheet.getContext("2d")!; c.fillStyle = INK; c.fillRect(2, 0, 4, 8); return sheet; }
/** Sein Haus, mit dem Pinsel gezogen: Da geht es zurück in die Wohnung. */
export function house(): HTMLCanvasElement {
  const sheet = canvas(132, 132), c = sheet.getContext("2d")!, pull = (seed: number, width: number, ...line: P2[]) => brush(c, line, { width, color: INK, seed, dry: 0.94 });
  c.fillStyle = "#ff6f52"; c.fillRect(56, 76, 24, 36); pull(3, 11, [12, 64], [66, 20], [120, 62]); pull(5, 10, [28, 58], [29, 112]); pull(7, 10, [104, 58], [103, 113]); pull(9, 10, [24, 112], [110, 111]); pull(11, 7, [56, 110], [56, 76], [80, 76], [80, 110]);
  return rimmed(sheet, 7);
}
