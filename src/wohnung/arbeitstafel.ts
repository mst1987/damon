import type { Head, Row } from "@/lib/arbeit-blick";
import { BLOCK_COLORS, isDark, PALE, YELLOW } from "@/lib/arbeit-farben";
import { spoken } from "@/lib/arbeitstag";
import { INK, note, PAPER, RED, write } from "@/wohnung/bogen";

/*
 * Der Tagesplan an der Korkwand. Er steht nicht bei den anderen Tafeln: Die
 * kennt auch, was an Claude geht, und von dort soll kein Weg zur Arbeit führen.
 */

/** Der Arbeitstag in Blöcken: Was läuft, ist gelb und grösser, was war, ist blass. Eine Pause bekommt keinen Zettel. Ausserhalb der Arbeitszeit hängt nur ein Schild da. */
export function paintDay(sheet: HTMLCanvasElement, { works, rows, head }: { works: boolean; rows: readonly Row[]; head: Pick<Head, "name" | "then"> }): void {
  const c = sheet.getContext("2d")!, { width: w, height: h } = sheet, pin = (x: number, y: number) => { c.fillStyle = INK; c.beginPath(); c.arc(x, y + 4, 11, 0, 7); c.fill(); c.fillStyle = RED; c.beginPath(); c.arc(x - 1, y + 2, 7.5, 0, 7); c.fill(); };
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  if (!works) {
    note(c, w * 0.2, h * 0.24, w * 0.8, h * 0.76, 11, PAPER, 9); pin(w / 2, h * 0.25);
    write(c, head.name, w / 2, h * (head.then ? 0.5 : 0.545), { size: 92, weight: 850, color: INK, room: w * 0.54, center: true }); if (head.then) write(c, head.then, w / 2, h * 0.64, { size: 46, weight: 680, color: INK, room: w * 0.54, center: true });
    return;
  }
  const shown = rows.filter(({ kind, state }) => kind !== "pause" || state === "jetzt"), across = shown.length > 12 ? 5 : shown.length > 9 ? 4 : 3, down = Math.max(3, Math.ceil(shown.length / across)), wide = (w - 24) / across, high = (h - 24) / down;
  shown.forEach(({ kind, name, from, state }, n) => {
    const runs = state === "jetzt", past = state === "war", gap = runs ? 3 : 13, x = 12 + (n % across) * wide + gap, y = 12 + Math.floor(n / across) * high + gap, r = x + wide - 2 * gap, b = y + high - 2 * gap, ink = past ? "#6f6c66" : !runs && isDark(kind) ? PAPER : INK;
    note(c, x, y, r, b, n * 5 + 3, runs ? YELLOW : past ? PALE : kind === "pause" ? PAPER : BLOCK_COLORS[kind], runs ? 11 : 6); pin((x + r) / 2, y + 2);
    write(c, spoken(from), x + 24, y + (b - y) * 0.43, { size: 42, weight: 680, color: ink, room: r - x - 46 }); write(c, name, x + 24, y + (b - y) * 0.8, { size: runs ? 64 : 54, weight: 850, color: ink, room: r - x - 46, shrink: 0.6 });
  });
}
