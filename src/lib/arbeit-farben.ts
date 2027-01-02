import type { BlockKind } from "@/lib/arbeitstag";

/** Die Farben des Arbeitstags. Am Tisch und an der Wand sind es dieselben: Gelb läuft, blass ist vorbei. */
export const YELLOW = "#ffd04d", GREEN = "#a9d3a0", BLUE = "#c3cbd9", COAL = "#3a435c", SAND = "#f1e2b4", PALE = "#dcd8cc", LIGHT = "#dcead5", CREAM = "#f7f2e4";
const PAPER = "#fffefb";
export const BLOCK_COLORS: Record<BlockKind, string> = { start: PAPER, focus: GREEN, pause: "none", reviews: BLUE, lunch: SAND, buffer: PAPER, meeting: COAL, appointment: COAL, small: LIGHT, close: PAPER };
export const isDark = (kind: BlockKind) => kind === "meeting" || kind === "appointment";
