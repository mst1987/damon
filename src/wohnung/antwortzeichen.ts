import { drift, type P2 } from "@/wohnung/pinsel";
import type { Beat, Meaning, Sense } from "@/wohnung/sinn";

/**
 * Die Zeichen auf den Antworten, mit dem Tuschepinsel gezogen: Jeder Strich
 * setzt an, schwillt an und läuft schmal aus. Dahinter liegt eine Fläche, ein
 * wenig verrutscht wie auf einem Druck. Raster 24. Heraus kommen nur Pfade.
 */
export type Sign = { /** Die Fläche dahinter. */ fill: string; ink: string; /** Auf dem Kalenderblatt steht der Tag. */ number?: string };

const n1 = (n: number) => n.toFixed(2);
/** Eine weiche Linie durch diese Punkte. */
function smooth(line: readonly P2[], parts = 9): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < line.length - 1; i += 1) {
    const [a, b, c, d] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]];
    for (let s = 0; s < parts; s += 1) { const t = s / parts, at = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); out.push([at(0), at(1)]); }
  }
  return [...out, line[line.length - 1]];
}
let seed = 0;
/** Ein Pinselstrich als Umriss. */
function pull(width: number, ...line: P2[]): string {
  seed += 1;
  const points = smooth(line), last = points.length - 1, left: string[] = [], right: string[] = [];
  const half = points.map((_, i) => { const t = i / last; return (width / 2) * (0.8 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.3))) * (t > 0.72 ? 1 - ((t - 0.72) / 0.28) * 0.42 : 1) * (0.93 + 0.14 * drift(t * 5, seed)); });
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(last, i + 1)], l = Math.hypot(bx - ax, by - ay) || 1, [p, q] = [-(by - ay) / l, (bx - ax) / l];
    left.push(`${n1(x + p * half[i])} ${n1(y + q * half[i])}`); right.unshift(`${n1(x - p * half[i])} ${n1(y - q * half[i])}`);
  });
  const end = (r: number, to: string) => `A${n1(r)} ${n1(r)} 0 0 0 ${to}`;
  return `M${left.join("L")}${end(half[last], right[0])}L${right.slice(1).join("L")}${end(half[0], left[0])}Z`;
}
const arc = (x: number, y: number, rx: number, ry: number, from: number, sweep: number): P2[] => Array.from({ length: 13 }, (_, i): P2 => { const a = from + (sweep * i) / 12; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
const dot = (x: number, y: number, r: number, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0Z`;
/** Ein Kasten aus vier Strichen, die sich an den Ecken kreuzen. */
const box = (l: number, t: number, r: number, b: number, width = 2.3) => pull(width, [l - 0.4, t + 0.2], [r + 0.5, t - 0.2]) + pull(width, [r, t - 0.3], [r + 0.1, b + 0.4]) + pull(width, [r + 0.4, b], [l - 0.5, b + 0.2]) + pull(width, [l, b + 0.4], [l + 0.1, t - 0.4]);
const plain = (l: number, t: number, r: number, b: number) => `M${l + 1} ${t + 1}L${r + 1.2} ${t + 0.8}L${r + 1} ${b + 1}L${l + 0.8} ${b + 1.2}Z`;
const leaf = plain(3.8, 5.4, 20.2, 20.4), leafInk = () => box(3.8, 5.4, 20.2, 20.4) + pull(2.6, [8.2, 2.6], [8.3, 7.4]) + pull(2.6, [15.8, 2.6], [15.9, 7.4]);
const QUARTER = Math.PI / 2;

const DRAWN: Record<Exclude<Sense, "clock" | "day">, () => Sign> = {
  done: () => ({ fill: plain(3, 6, 17.4, 20.4), ink: box(3, 6.2, 17.4, 20.4) + pull(3.4, [6.6, 11.2], [10.6, 16.4]) + pull(3.7, [10.2, 16.8], [14.8, 9.6], [21.8, 2.6]) }),
  yes: () => ({ fill: "", ink: pull(4, [3.2, 12.2], [6.4, 14.8], [9.4, 19]) + pull(4.4, [9, 19.4], [13.4, 11.8], [21.2, 4]) }),
  no: () => ({ fill: "", ink: pull(3.9, [4.8, 5.2], [12, 11.6], [19.4, 19.2]) + pull(3.9, [19, 4.8], [12.4, 11.8], [5, 19.4]) }),
  fine: () => ({ fill: "", ink: dot(7.6, 8.2, 1.9, 2.3) + dot(16.4, 8, 1.9, 2.3) + pull(3.3, [3.8, 13.2], [7, 17.6], [12, 19.2], [17, 17.4], [20.4, 12.8]) }),
  undo: () => ({ fill: "", ink: pull(3.3, [4.4, 9.2], [13.4, 8.6], [19.2, 11.4], [19.4, 17], [14.6, 20], [9.4, 20]) + pull(3.2, [10, 3.4], [7, 6.4], [3.6, 9.2]) + pull(3.2, [3.6, 9], [6.8, 11.8], [10.2, 14.8]) }),
  back: () => ({ fill: "", ink: pull(3.4, [21, 12], [12, 12.3], [4, 12]) + pull(3.4, [10.8, 4.8], [7.4, 8.6], [3.4, 12.2]) + pull(3.4, [3.4, 11.9], [7.2, 15.6], [11, 19.4]) }),
  next: () => ({ fill: "", ink: pull(3.4, [3, 12], [12, 11.7], [20, 12]) + pull(3.4, [13.2, 4.8], [16.6, 8.6], [20.6, 12.2]) + pull(3.4, [20.6, 11.9], [16.8, 15.6], [13, 19.4]) }),
  skip: () => ({ fill: dot(11.4, 18.4, 3.2), ink: dot(10.6, 17.6, 2.7) + pull(3.1, [2.6, 14.4], [5, 7.6], [11, 4.6], [16.8, 7.4], [19, 14]) + pull(3, [14.4, 11.4], [16.6, 13.6], [19.4, 15.6]) + pull(3, [19.2, 15.6], [20.8, 12.6], [22, 9.4]) }),
  remove: () => ({ fill: "M7 8.4L20 8L18.4 21.6L8.4 21.8Z", ink: pull(2.7, [3, 7], [12, 6.4], [21, 6.7]) + pull(2.2, [8.6, 6.4], [9.2, 3.2], [14.8, 3], [15.4, 6.2]) + pull(2.4, [5.6, 7.4], [6.3, 14], [7.3, 21]) + pull(2.4, [6.8, 20.8], [17.2, 20.6]) + pull(2.4, [18.4, 7.2], [17.8, 14], [16.8, 21]) + pull(2, [10.1, 10.8], [10.5, 17.2]) + pull(2, [13.9, 10.8], [13.5, 17.2]) }),
  write: () => ({ fill: "M5.2 20.8L6.4 15.6L16.8 5L21 9.2L10.4 19.6Z", ink: pull(2.4, [3.4, 20.6], [4.9, 14.9], [15.6, 3.8]) + pull(2.5, [15.4, 3.8], [18.2, 5.8], [20.3, 8.6]) + pull(2.4, [20.2, 8.2], [9.2, 19], [3.2, 20.9]) + pull(2, [12.8, 6.6], [17.3, 11.1]) + pull(2.6, [3.3, 20.8], [5.8, 20]) }),
  talk: () => ({ fill: dot(12.8, 11.4, 8.8, 6.8), ink: pull(2.5, ...arc(12, 10.5, 9.2, 7.2, 1.95, 5.75)) + pull(2.3, [8.6, 17], [7.4, 19.4], [5, 21.8]) + pull(2.3, [5, 21.8], [9.4, 20.8], [13, 17.4]) + dot(8, 10.6, 1.35) + dot(12.1, 10.4, 1.35) + dot(16.2, 10.6, 1.35) }),
  shop: () => ({ fill: "M4.6 11.2L21.2 11L18.9 21.4L7.2 21.6Z", ink: pull(2.4, [6.2, 10.4], [7.8, 4.6], [12, 2.8], [16.2, 4.6], [17.8, 10.2]) + pull(3, [2, 10.5], [12, 10], [22, 10.2]) + pull(2.3, [3.7, 11], [4.8, 16], [6.5, 20.8]) + pull(2.5, [6, 20.7], [18, 20.5]) + pull(2.3, [20.3, 10.8], [19.2, 16], [17.5, 20.8]) + pull(1.9, [9.3, 13], [9.8, 17.8]) + pull(1.9, [14.7, 13], [14.2, 17.8]) }),
  fridge: () => ({ fill: plain(5.2, 2.6, 18.8, 21.2), ink: box(5.2, 2.6, 18.8, 21.2) + pull(2.2, [5, 9.6], [19, 9.4]) + pull(2.2, [8.9, 5.2], [9, 7.2]) + pull(2.2, [8.9, 12.2], [9, 15.8]) }),
  list: () => ({ fill: [3.4, 9.6, 15.8].map((y) => plain(3, y, 7, y + 4)).join(""), ink: [3.4, 9.7, 16].map((y, i) => box(3, y, 7, y + 4, 1.9) + pull(2.9, [10.6, y + 2.2], [15, y + 1.8], [21.4 - i * 1.6, y + 2.2])).join("") }),
  week: () => ({ fill: plain(2.8, 4.4, 21.2, 9.4), ink: box(2.8, 4.4, 21.2, 20) + pull(2, [3, 9.4], [21, 9.3]) + pull(1.8, [9, 9.6], [9.1, 19.6]) + pull(1.8, [15, 9.6], [15.1, 19.6]) }),
  series: () => ({ fill: plain(2.8, 13.6, 7.2, 20.4) + plain(9.8, 8.6, 14.2, 20.4) + plain(16.8, 3.4, 21.2, 20.4), ink: box(2.8, 13.6, 7.2, 20.4, 2.1) + box(9.8, 8.6, 14.2, 20.4, 2.1) + box(16.8, 3.4, 21.2, 20.4, 2.1) }),
  routine: () => ({ fill: dot(12.6, 12.6, 3), ink: pull(3, ...arc(12, 12, 8.6, 8.4, -2.9, 2.5)) + pull(3, ...arc(12, 12, 8.6, 8.4, 0.25, 2.5)) + pull(2.8, [20.6, 3], [20.4, 6.2], [19.6, 9.6]) + pull(2.8, [19.8, 9.5], [16.6, 9.4], [13.6, 8.4]) + pull(2.8, [3.4, 21], [3.6, 17.8], [4.4, 14.4]) + pull(2.8, [4.2, 14.5], [7.4, 14.6], [10.4, 15.6]) }),
  evening: () => ({ fill: "M10.6 4.2A9 9 0 1 0 21 16.4A8.4 8.4 0 0 1 10.6 4.2Z", ink: pull(2.5, ...arc(11.2, 12.8, 9, 9, -1.9, -4.75)) + pull(2.3, [8.6, 4.2], [8.8, 9.6], [12.6, 14.4], [19.8, 15.6]) + pull(1.9, [17.6, 3], [17.7, 8.6]) + pull(1.9, [14.8, 5.8], [20.6, 5.7]) }),
  plug: () => ({ fill: "M6.8 8.8H19V12.4A6 6 0 0 1 6.8 12.4Z", ink: pull(2.6, [8.8, 2.4], [8.9, 7.6]) + pull(2.6, [15.2, 2.4], [15.1, 7.6]) + pull(2.5, [4.6, 8.1], [19.4, 7.9]) + pull(2.4, [6, 8.2], [6.3, 12.6], [9, 16], [12, 16.8], [15, 16], [17.7, 12.6], [18, 8]) + pull(2.8, [12, 16.8], [12.1, 19.4], [14, 21.4], [17.8, 21.4]) }),
  read: () => ({ fill: "M3.8 6.4L8.6 5.8L12.8 7.8L17.2 5.8L22 6.4L21.8 19L16.8 18.6L12.8 20.8L8.6 18.6L4 19.2Z", ink: pull(2.2, [12, 6.6], [12.1, 20.4]) + pull(2.3, [12.1, 7], [8, 4.7], [2.6, 5.2]) + pull(2.3, [2.8, 5], [3, 18.6]) + pull(2.3, [2.8, 18.4], [8, 17.8], [12, 20.6]) + pull(2.3, [11.9, 7], [16, 4.7], [21.4, 5.2]) + pull(2.3, [21.2, 5], [21, 18.6]) + pull(2.3, [21.2, 18.4], [16, 17.8], [12, 20.6]) }),
  look: () => ({ fill: "M3 13.2L7.6 8.2L13 6.4L18.6 8.4L22 13L18 17.4L13 19.2L7.6 17.6Z", ink: pull(2.6, [1.8, 12.6], [6.4, 7.2], [12, 5.2], [17.6, 7.2], [22.2, 12.4]) + pull(2.2, [22, 12.2], [17.6, 16.8], [12, 18.6], [6.4, 16.8], [2, 12.4]) + dot(12, 11.8, 3.5) }),
  aloud: () => ({ fill: "M4 10L8.4 9.8L13.6 5.6V20L8.4 15.8L4 15.6Z", ink: pull(2.3, [2.9, 8.9], [3, 15.3]) + pull(2.3, [2.7, 9], [7.4, 8.9], [12.9, 4.2]) + pull(2.3, [12.7, 3.9], [12.8, 20.2]) + pull(2.3, [12.9, 19.9], [7.4, 15.1], [2.7, 15.1]) + pull(2.5, [16, 8.4], [17.5, 12], [16, 15.8]) + pull(2.5, [19, 5.4], [21.6, 12], [19, 18.8]) }),
  quiet: () => ({ fill: "M4 10L8.4 9.8L13.6 5.6V20L8.4 15.8L4 15.6Z", ink: pull(2.3, [2.9, 8.9], [3, 15.3]) + pull(2.3, [2.7, 9], [7.4, 8.9], [12.9, 4.2]) + pull(2.3, [12.7, 3.9], [12.8, 20.2]) + pull(2.3, [12.9, 19.9], [7.4, 15.1], [2.7, 15.1]) + pull(2.5, [16.2, 9], [22, 15.4]) + pull(2.5, [21.8, 8.8], [16.2, 15.6]) }),
  paint: () => ({ fill: "M4.4 21.4C6 19.8 5.4 17 8 14.8C10.4 13 13.4 15.6 12 18.2C10.6 20.8 7.4 21.8 4.4 21.4Z", ink: pull(3.4, [21.2, 2.6], [17, 7], [11.8, 13.2]) + pull(2.3, [11.2, 13.6], [7, 13.8], [5.6, 17.8], [3.2, 20.8]) + pull(2.3, [3, 20.9], [8, 21.2], [11.4, 18.2], [11.6, 13.8]) }),
  dance: () => ({ fill: "M9.6 5.6L20 3.6V7.6L9.6 9.6Z", ink: pull(2.4, [8.9, 18.4], [9, 4.8]) + pull(3.4, [8.8, 5.4], [20, 3]) + pull(2.4, [19.3, 3.2], [19.3, 16.4]) + dot(6.3, 18.4, 3.3, 2.7) + dot(16.7, 16.4, 3.3, 2.7) }),
  more: () => ({ fill: "", ink: dot(4.8, 12.2, 2.5) + dot(12, 11.9, 2.5) + dot(19.2, 12.2, 2.5) }),
  idea: () => ({ fill: dot(12.8, 10.2, 6.9), ink: pull(2.5, ...arc(12, 9.4, 7.3, 7.2, 2.2, 5), [15.8, 15.6], [15.2, 17.4]) + pull(2.3, [8.8, 17.8], [15.4, 17.5]) + pull(2.3, [9.6, 21], [14.6, 20.8]) + pull(1.9, [9.2, 9.6], [12, 12.4], [14.8, 9.4]) }),
};

/** Die Fächer der Zeitung. */
const PRINTED: Record<Beat, () => Sign> = {
  paper: () => ({ fill: plain(2.6, 4.4, 17.4, 20), ink: box(2.6, 4.4, 17.4, 20) + pull(2.2, [17.4, 8.4], [21.6, 8.2]) + pull(2.2, [21.4, 8], [21.3, 17.6], [19.8, 20], [16.8, 20]) + pull(3, [6, 8.8], [14.4, 8.6]) + pull(1.9, [5.8, 12.8], [14.2, 12.7]) + pull(1.9, [5.8, 16.2], [12.4, 16.1]) }),
  world: () => ({ fill: dot(12.9, 12.8, 9), ink: pull(2.5, ...arc(12, 12, 9.4, 9.3, -1.9, 6.4)) + pull(1.9, ...arc(12, 12, 4.3, 9.2, -1.6, 6.3)) + pull(1.9, [3, 9], [12, 8.6], [21, 9]) + pull(1.9, [3.2, 15.4], [12, 15.8], [20.8, 15.3]) }),
  money: () => ({ fill: dot(12.9, 12.8, 9), ink: pull(2.5, ...arc(12, 12, 9.4, 9.3, -1.9, 6.4)) + pull(2.3, ...arc(13.4, 12, 4.2, 4.6, -0.75, -4.8)) + pull(1.9, [6.6, 10.6], [13.4, 10.4]) + pull(1.9, [6.6, 13.6], [12.8, 13.5]) }),
  sport: () => ({ fill: dot(12.9, 12.8, 9), ink: pull(2.5, ...arc(12, 12, 9.4, 9.3, -1.9, 6.4)) + "M12 7.6L16.2 10.8L14.7 15.6H9.3L7.8 10.8Z" + pull(1.9, [12, 8], [12, 3.2]) + pull(1.9, [15.8, 10.8], [20.6, 9.4]) + pull(1.9, [14.4, 15.4], [17.4, 19.2]) + pull(1.9, [9.6, 15.4], [6.6, 19.2]) + pull(1.9, [8.2, 10.8], [3.4, 9.4]) }),
  science: () => ({ fill: "M7.6 14.2H17.8L21 20.6L19.6 22H6L4.8 20.4Z", ink: pull(2.4, [7.6, 3], [16.4, 2.9]) + pull(2.3, [9.4, 3.2], [9.5, 9], [6.2, 15.4], [3.6, 20.4]) + pull(2.3, [14.6, 3.2], [14.5, 9], [17.8, 15.4], [20.4, 20.4]) + pull(2.6, [3.4, 20.8], [12, 21.2], [20.6, 20.8]) + pull(1.9, [7, 14.4], [17, 14.2]) + dot(10.4, 17.6, 1.3) + dot(14, 17.9, 1) }),
  weather: () => ({ fill: dot(9, 8.4, 4.6), ink: pull(2.2, ...arc(8.4, 8, 4.6, 4.6, 1.9, 3.9)) + pull(2, [8.3, 0.8], [8.3, 2]) + pull(2, [1, 8.2], [2.4, 8.2]) + pull(2, [3, 2.8], [4, 3.8]) + pull(2, [13.8, 2.8], [12.9, 3.8]) + pull(2.5, [6.6, 20.4], [3.6, 18.6], [4, 15], [7.4, 13.8], [9.4, 10.4], [13.8, 9.4], [17.4, 12.4], [20.8, 14.4], [21.4, 18], [18.8, 20.4]) + pull(2.5, [19.2, 20.4], [12, 20.7], [6, 20.3]) }),
  near: () => ({ fill: "M13 22.4C9 17.6 5.8 14 5.8 9.8A7.1 7.1 0 0 1 20 9.8C20 14 17 17.6 13 22.4Z", ink: pull(2.5, [12, 21.8], [8.4, 17], [5.2, 12.4], [4.9, 8.4], [7.4, 4], [12, 2.3]) + pull(2.5, [11.6, 2.3], [16.6, 4], [19.1, 8.4], [18.8, 12.4], [15.6, 17], [12, 21.8]) + dot(12, 9.4, 2.9) }),
};
export function beatSign(beat: Beat): Sign { seed = 40; return PRINTED[beat](); }

const made = new Map<string, Sign>();
/** Das Zeichen zu dieser Bedeutung. Die Uhr zeigt ihre Zeit, das Kalenderblatt seinen Tag. */
export function signOf({ sense, time, minutes, day }: Meaning): Sign {
  const key = `${sense} ${time ?? ""} ${minutes ?? ""} ${day ?? ""}`, known = made.get(key); if (known) return known;
  seed = 0;
  let sign: Sign;
  if (sense === "clock") {
    const [hour, minute] = (time ?? "10:10").split(":").map(Number), hand = (angle: number, long: number, width: number) => pull(width, [12, 12.2], [12 + Math.cos(angle - QUARTER) * long, 12.2 + Math.sin(angle - QUARTER) * long]);
    const face = pull(2.5, ...arc(12, 12.2, 9.3, 9.2, -1.9, 6.4));
    // „In 30 Minuten“ ist ein Stück vom Zifferblatt, „um drei“ sind zwei Zeiger.
    if (minutes) { const a = Math.min(6.2, (minutes / 60) * 2 * Math.PI) - QUARTER, r = 6; sign = { fill: dot(12.8, 13, 9), ink: `${face}M12 12.2V${12.2 - r}A${r} ${r} 0 ${minutes > 30 ? 1 : 0} 1 ${n1(12 + Math.cos(a) * r)} ${n1(12.2 + Math.sin(a) * r)}Z` }; }
    else sign = { fill: dot(12.8, 13, 9), ink: face + hand(((hour % 12) + minute / 60) * (Math.PI / 6), 4.2, 2.6) + hand((minute / 60) * 2 * Math.PI, 6.4, 2.1) };
  } else if (sense === "day") {
    sign = day ? { fill: leaf, ink: leafInk(), number: String(Number(day.slice(8))) } : { fill: leaf, ink: leafInk() + pull(2.6, [7.2, 13.4], [16.4, 13.2]) + pull(2.5, [12.8, 9.6], [16.9, 13.3]) + pull(2.5, [16.9, 13.1], [13, 17]) };
  } else sign = DRAWN[sense]();
  made.set(key, sign);
  return sign;
}
