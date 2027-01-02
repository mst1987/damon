import type { MealDay } from "@/lib/essen-antworten";
import { INK, note, PAPER, write } from "@/wohnung/bogen";
import { drawOn } from "@/wohnung/essensplan-bilder";
import type { Place } from "@/wohnung/dinge";
import { brush } from "@/wohnung/pinsel";

/**
 * Die Tafel an der Küchenwand: links groß, was es heute gibt, rechts die nächsten
 * sechs Tage, jeder als Bild. Sie hängt über dem Regalbrett neben dem Kühlschrank,
 * dort steht Damon nie davor. Wer sie antippt, plant dort weiter.
 */
export const MENU: Place = { at: [-22, 252, -492], wide: 196, high: 106 };
export const MENU_SHEET = [784, 424] as const;

/** Ein langer Name kommt in zwei Zeilen, getrennt an dem Wort, das der Mitte am nächsten ist. */
export function inLines(name: string, most = 15): readonly string[] {
  const words = name.split(" "); if (name.length <= most || words.length < 2) return [name];
  let best = 1, gap = Infinity; for (let n = 1; n < words.length; n += 1) { const apart = Math.abs(words.slice(0, n).join(" ").length - words.slice(n).join(" ").length); if (apart < gap) { best = n; gap = apart; } }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

export function paintMenu(sheet: HTMLCanvasElement, week: readonly MealDay[]) {
  const c = sheet.getContext("2d")!, { width: w, height: h } = sheet, split = 356, [today, ...next] = week, meal = today?.meal ?? null; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  note(c, 14, 22, w - 6, h - 4, 14, "#e9e4d8", 7); note(c, 8, 14, w - 14, h - 14, 33, PAPER, 8);
  c.save(); c.beginPath(); c.rect(15, 21, w - 36, 74); c.clip(); c.fillStyle = "#5f9a7f"; c.fillRect(0, 0, w, 110); brush(c, [[0, 60], [w * 0.5, 54], [w + 40, 58]], { width: 74, color: "rgba(255,255,255,.12)", seed: 4, dry: 0.7 }); c.restore();
  brush(c, [[14, 95], [w / 2, 93], [w - 24, 96]], { width: 6, color: INK, seed: 9, dry: 1 });
  const middle = split / 2 + 4, cell = (w - split - 16) / 3;
  write(c, "Heute", middle, 76, { size: 54, weight: 850, color: "#ffffff", center: true }); write(c, "Die Woche", split + cell * 1.5, 76, { size: 54, weight: 850, color: "#ffffff", center: true });
  brush(c, [[split, 98], [split + 2, h / 2], [split - 1, h - 24]], { width: 5, color: INK, seed: 12, dry: 1 });
  const lines = inLines(meal ? meal.name : "Noch offen"), small = lines.length > 1;
  drawOn(c, meal?.picture ?? { kind: "gericht", name: "teller" }, middle, small ? 210 : 222, small ? 200 : 222);
  if (!meal) write(c, "?", middle, 250, { size: 92, weight: 850, color: INK, center: true });
  lines.forEach((line, n) => write(c, line, middle, h - (small ? 76 : 48) + n * 42, { size: small ? 38 : 44, weight: 800, color: INK, room: split - 40, shrink: 0.6, center: true }));
  // Ein freier Tag bleibt ein blasser Teller: So sieht man die Lücke, ohne zu lesen.
  next.slice(0, 6).forEach(({ name, meal: one }, n) => {
    const x = split + cell * ((n % 3) + 0.5), y = 104 + (n < 3 ? 0 : 152); write(c, name, x, y + 36, { size: 38, weight: 850, color: INK, center: true });
    c.save(); if (!one) c.globalAlpha = 0.3; drawOn(c, one?.picture ?? { kind: "gericht", name: "teller" }, x, y + 92, 100); c.restore();
  });
}
