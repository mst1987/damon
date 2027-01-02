import { arc, outline, smooth, type P2 } from "@/wohnung/pinsel";

/**
 * Die Zeichen an den Dingen, mit demselben Pinsel gezogen wie die auf den
 * Antworten (`antwortzeichen.ts`). Jedes besteht aus Teilen, und was sich bewegt,
 * hat einen Namen: So heisst die Bewegung in `wohnung.css` (`wo-t-<Name>`).
 * Raster 24, der Pfeil sitzt rechts daneben. Heraus kommen nur Pfade.
 */
type Tone = "haupt" | "neben" | "papier" | "tusche";
type Piece = { tone?: Tone; /** Die Fläche. */ body?: string; /** Die Kontur mit dem Pinsel. */ ink?: string };
type Part = { moves?: string; /** Darum dreht oder klappt es. */ around?: P2; pieces: readonly Piece[] };

const n1 = (n: number) => n.toFixed(2);
let seed = 0;
const pull = (width: number, points: readonly P2[]) => outline(width, points, (seed += 1));
const closed = (points: readonly P2[]) => `M${points.map(([x, y]) => `${n1(x)} ${n1(y)}`).join("L")}Z`;
/** Gerade Kanten gehen ein Stück über die Ecke hinaus, dann bleibt keine Lücke. */
function beyond(edge: readonly P2[]): readonly P2[] { if (edge.length > 2) return edge; const [[ax, ay], [bx, by]] = edge, l = Math.hypot(bx - ax, by - ay) || 1, [p, q] = [((bx - ax) / l) * 0.55, ((by - ay) / l) * 0.55]; return [[ax - p, ay - q], [bx + p, by + q]]; }
/** Eine Fläche aus Kanten; an jeder Ecke setzt der Pinsel neu an. */
const form = (tone: Tone, edges: readonly (readonly P2[])[], width = 2.1): Piece => ({ tone, body: closed(edges.flatMap((edge) => (edge.length > 2 ? smooth(edge) : edge).slice(0, -1))), ink: edges.map((edge) => pull(width, beyond(edge))).join("") });
const box = (tone: Tone, l: number, t: number, r: number, b: number, width?: number) => form(tone, [[[l, t], [r, t - 0.2]], [[r, t - 0.2], [r + 0.1, b]], [[r + 0.1, b], [l, b + 0.1]], [[l, b + 0.1], [l, t]]], width);
const blob = (tone: Tone, x: number, y: number, rx: number, ry: number, width = 2): Piece => ({ tone, body: closed(arc(x, y, rx, ry, 0, 2 * Math.PI)), ink: pull(width, arc(x, y, rx, ry, -1.9, 6.4)) });
const line = (width: number, ...points: P2[]): Piece => ({ ink: pull(width, points) });
const dot = (x: number, y: number, r: number): Piece => ({ tone: "tusche", body: closed(arc(x, y, r, r, 0, 2 * Math.PI)) });
const still = (...pieces: Piece[]): Part => ({ pieces }), part = (moves: string, around: P2, ...pieces: Piece[]): Part => ({ moves, around, pieces });

const SIGNS = {
  kuehlschrank: () => [
    still(box("papier", 5, 2, 19, 21.8), line(1.5, [5.4, 9], [18.6, 9]), line(1.5, [5.4, 15.4], [18.6, 15.4]), blob("haupt", 9.4, 6.6, 1.9, 1.9, 1.5), box("neben", 8, 11.2, 11.6, 15.2, 1.5), blob("haupt", 10, 19, 2.2, 1.8, 1.5)),
    part("tuer", [19, 12], box("haupt", 5, 2, 19, 21.8), line(1.8, [5, 9.4], [19, 9.2]), line(2.1, [8.6, 4.9], [8.7, 7]), line(2.1, [8.6, 12], [8.7, 15.6])),
  ],
  tasse: () => [
    part("dampf", [8, 7], line(1.9, [8, 7.2], [6.9, 5.4], [8.9, 3.4], [8, 1])), part("dampf2", [13, 7], line(1.9, [13.2, 7.2], [12.1, 5.4], [14.1, 3.4], [13.2, 1])),
    part("becher", [10.6, 20], line(2.3, [16.6, 11.8], [21, 11.4], [21, 16.4], [16, 17.6]), form("haupt", [[[4.2, 9.6], [4.6, 17], [6.6, 21]], [[6.6, 21], [14.8, 21]], [[14.8, 21], [16.6, 17], [17, 9.6]], [[17, 9.6], [4.2, 9.6]]])),
  ],
  kalender: () => [
    still(box("papier", 3.6, 9, 20.4, 21), line(2, [9.2, 13], [12.2, 11.6], [14.4, 13.4], [9.4, 18.6]), line(2, [9.2, 18.7], [15, 18.5])),
    part("blatt", [12, 9], box("papier", 3.6, 9, 20.4, 21), line(2.1, [9.8, 13.2], [12.6, 11.5]), line(2.3, [12.6, 11.6], [12.5, 19])),
    still(box("haupt", 3.6, 4.6, 20.4, 9.2), line(2.3, [8, 2.2], [8.1, 6.4]), line(2.3, [16, 2.2], [16.1, 6.4])),
  ],
  topf: () => [
    part("dampf", [8, 8], line(1.9, [8.6, 9.4], [7.5, 7.4], [9.5, 5.2], [8.6, 2.6])), part("dampf2", [14, 8], line(1.9, [14.6, 9.4], [13.5, 7.4], [15.5, 5.2], [14.6, 2.6])),
    still(line(2.1, [4.4, 13.4], [1.2, 13], [1.5, 16], [4.8, 16.2]), line(2.1, [19.6, 13.4], [22.8, 13], [22.5, 16], [19.2, 16.2]), form("haupt", [[[4, 11.4], [4.5, 18], [6.6, 21]], [[6.6, 21], [17.4, 21]], [[17.4, 21], [19.5, 18], [20, 11.4]], [[20, 11.4], [4, 11.4]]])),
    part("deckel", [19.4, 11.2], form("neben", [[[3.6, 11.2], [5.8, 8], [12, 7], [18.2, 8], [20.4, 11.2]], [[20.4, 11.2], [3.6, 11.2]]]), dot(12, 5.4, 1.7)),
  ],
  essensplan: () => [
    still(blob("neben", 9.4, 15.2, 3.4, 3.2, 1.8), blob("papier", 15, 15.6, 2.9, 2.7, 1.8)),
    part("deckel", [21.6, 17.6], form("haupt", [[[2.6, 17.6], [4, 11.6], [7.6, 7.8], [12, 6.6], [16.4, 7.8], [20, 11.6], [21.4, 17.6]], [[21.4, 17.6], [2.6, 17.6]]]), dot(12, 4.4, 1.8), line(1.6, [6.8, 14], [8.6, 11.2], [11, 10])),
    still(line(2.8, [0.9, 18.9], [23.1, 18.7]), line(2.2, [6, 21.7], [18, 21.6])),
  ],
  wagen: () => [
    part("ware", [14, 9], blob("neben", 10.2, 5.8, 3, 2.9, 1.9), box("papier", 14, 2.6, 18.6, 8.4, 1.9)),
    still(line(2.3, [0.8, 3.2], [3.8, 3.6], [5.6, 8]), form("haupt", [[[5.2, 7.6], [22.6, 7.6]], [[22.6, 7.6], [20, 15.2]], [[20, 15.2], [7.4, 15.4]], [[7.4, 15.4], [5.2, 7.6]]]), line(1.4, [11.2, 8], [11.8, 15]), line(1.4, [16.6, 8], [16, 15]), line(2.1, [7.4, 15.4], [7.2, 18], [20, 17.9])),
    part("rad", [9.6, 20.9], blob("papier", 9.6, 20.9, 2, 2, 1.8), line(1.2, [9.6, 19.4], [9.6, 21])), part("rad", [17.6, 20.9], blob("papier", 17.6, 20.9, 2, 2, 1.8), line(1.2, [17.6, 19.4], [17.6, 21])),
  ],
  birne: () => [
    part("strahl", [12, 10], line(2, [3, 2.4], [5, 4.2]), line(2, [21, 2.4], [19, 4.2]), line(2, [0.4, 10.4], [3, 10.4]), line(2, [23.6, 10.4], [21, 10.4])),
    still(form("papier", [[[9, 16.4], [6.4, 12.6], [5.4, 9], [7.6, 4.6], [12, 2.9], [16.4, 4.6], [18.6, 9], [17.6, 12.6], [15, 16.4]], [[15, 16.4], [9, 16.4]]])),
    part("licht", [12, 10], form("haupt", [[[9, 16.4], [6.4, 12.6], [5.4, 9], [7.6, 4.6], [12, 2.9], [16.4, 4.6], [18.6, 9], [17.6, 12.6], [15, 16.4]], [[15, 16.4], [9, 16.4]]])),
    still(line(1.7, [9.4, 9.6], [12, 12.2], [14.6, 9.4]), line(2.1, [8.8, 18.9], [15.3, 18.7]), line(2.1, [10, 21.6], [14.2, 21.5])),
  ],
  kanne: () => [
    part("tropfen", [0, 15], blob("neben", -0.4, 15, 1.2, 1.7, 1.3)), part("tropfen2", [3, 15], blob("neben", 2.6, 16, 1.2, 1.7, 1.3)),
    part("kanne", [13, 15], line(2.2, [9.8, 10.2], [11, 5.4], [15.8, 5.4], [17, 10.2]), line(2.3, [18.6, 12], [22.8, 11.4], [22.6, 17.6], [18.9, 18.6]), line(3, [8.2, 17.4], [5.4, 14.2], [3, 8.4]), line(2.6, [0.8, 9.4], [5.2, 7]), form("haupt", [[[8.2, 10.4], [18.4, 10.4]], [[18.4, 10.4], [19.2, 21]], [[19.2, 21], [7.4, 21]], [[7.4, 21], [8.2, 10.4]]])),
  ],
  pinsel: () => [
    part("strich", [2, 19.6], { tone: "haupt", body: pull(6.4, [[2, 19.4], [8, 18.6], [15, 20.2], [22.6, 19]]) }),
    part("pinsel", [8, 18], form("papier", [[[10.6, 11], [19, 1.6]], [[19, 1.6], [22.2, 4.4]], [[22.2, 4.4], [13.6, 13.8]], [[13.6, 13.8], [10.6, 11]]]), form("tusche", [[[6.4, 18.4], [7, 13.8], [10.2, 11.2]], [[10.2, 11.2], [13.4, 14.2]], [[13.4, 14.2], [11.2, 17.4], [6.4, 18.4]]])),
  ],
  buch: () => [
    still(form("haupt", [[[1, 7], [23, 7]], [[23, 7], [23, 21]], [[23, 21], [1, 21]], [[1, 21], [1, 7]]]), form("papier", [[[12, 6.6], [8, 4.4], [2.8, 5]], [[2.8, 5], [2.9, 18]], [[2.9, 18], [8, 17.4], [12, 19.6]], [[12, 19.6], [12, 6.6]]]), form("papier", [[[12, 6.6], [16, 4.4], [21.2, 5]], [[21.2, 5], [21.1, 18]], [[21.1, 18], [16, 17.4], [12, 19.6]], [[12, 19.6], [12, 6.6]]]), line(1.4, [5.2, 9], [9.4, 9]), line(1.4, [5.2, 12.6], [9.4, 12.8]), line(1.4, [14.6, 9], [18.8, 9]), line(1.4, [14.6, 12.8], [17.4, 12.6])),
    part("seite", [12, 12], form("papier", [[[12, 6.6], [16, 4.4], [21.2, 5]], [[21.2, 5], [21.1, 18]], [[21.1, 18], [16, 17.4], [12, 19.6]], [[12, 19.6], [12, 6.6]]])),
  ],
  liste: () => [
    still(box("papier", 3.8, 3.2, 20.2, 21.6), box("neben", 6.2, 8.4, 9, 11.2, 1.4), box("neben", 6.2, 14.8, 9, 17.6, 1.4), line(2.2, [12, 9.9], [17.4, 9.7]), line(2.2, [12, 16.3], [16.4, 16.1]), blob("haupt", 12, 3.4, 2.5, 2.3, 1.7)),
    part("haken", [8, 10], line(3.1, [5.4, 9.2], [7.8, 11.8]), line(3.2, [7.6, 12], [9.6, 8.2], [12.8, 4.8])),
  ],
  zeitung: () => [
    part("bogen", [16.6, 12], box("papier", 16.6, 5.4, 24, 21), line(1.5, [19, 10], [22, 9.9]), line(1.5, [19, 14.4], [22, 14.3])),
    still(box("papier", 0.8, 2.6, 17.2, 21), { tone: "haupt", body: "M3.6 9.6L10 9.4L10.2 15.2L3.8 15.4Z" }, line(3.3, [3.8, 6.2], [14.4, 6]), line(1.7, [12, 10.6], [14.8, 10.5]), line(1.7, [12, 14.4], [14.8, 14.3]), line(1.7, [3.8, 18.2], [14.6, 18.1])),
  ],
  fenster: () => [
    still(box("neben", 2.6, 2.4, 21.4, 21), { tone: "haupt", body: "M3.4 16.4H20.6V20.4H3.4Z" }, { tone: "tusche", body: "M7.6 18V11L9.5 5.4L11.3 11V12.4H12.7V11L14.5 5.4L16.4 11V18Z" }),
    part("fluegel", [2.6, 12], box("papier", 2.6, 2.4, 11.8, 21), line(1.4, [5, 8], [9, 4.8])), part("fluegel2", [21.4, 12], box("papier", 12.2, 2.4, 21.4, 21), line(1.4, [15, 8], [19, 4.8])),
  ],
  woche: () => [
    still(box("papier", 1.6, 3.6, 22.4, 20.8), box("haupt", 1.6, 3.6, 22.4, 8.2), line(1.5, [8.6, 8.4], [8.7, 20.4]), line(1.5, [15.4, 8.4], [15.5, 20.4]), box("neben", 10.4, 10.8, 13.6, 14, 1.3)),
    part("zettel", [5.2, 12.4], box("haupt", 3.6, 10.8, 6.8, 14, 1.5)),
  ],
  fach: () => [
    still(form("neben", [[[2.2, 9.4], [4.6, 5.6]], [[4.6, 5.6], [19.4, 5.6]], [[19.4, 5.6], [21.8, 9.4]], [[21.8, 9.4], [2.2, 9.4]]], 1.7)),
    part("brief", [12, 9], box("papier", 5, 1.6, 19, 13), line(1.7, [5.4, 2], [12, 7.6], [18.6, 2])),
    still(box("haupt", 1.6, 9.4, 22.4, 21.4), box("papier", 7.4, 13.4, 16.6, 17.4, 1.5)),
  ],
  code: () => [
    still(line(2.6, [12, 17], [12, 21]), line(2.3, [7, 21.3], [17, 21.2]), box("haupt", 0.8, 2.4, 23.2, 17.2)),
    part("klammer", [6, 10], line(2.2, [8.2, 6], [4.4, 9.8], [8.4, 13.4])), part("klammer2", [12, 10], line(2, [13.6, 5.4], [10.6, 14])), part("klammer3", [18, 10], line(2.2, [15.8, 6], [19.6, 9.8], [15.6, 13.4])),
  ],
  flamme: () => [
    part("flamme", [12, 21], form("haupt", [[[12.6, 1.4], [13.8, 5.6], [18.4, 9.8], [19.9, 15], [17.2, 19.9], [12, 21.9]], [[12, 21.9], [6.8, 19.9], [4.1, 15.2], [5.2, 10.4], [7.8, 6.8]], [[7.8, 6.8], [8.4, 9.2], [10, 10.2]], [[10, 10.2], [9.8, 5.8], [12.6, 1.4]]])),
    part("kern", [12, 20], form("papier", [[[12.2, 11.4], [15.2, 15], [14.8, 18.4], [12, 20]], [[12, 20], [9.2, 18.4], [9, 15.4], [12.2, 11.4]]], 1.5)),
    part("haken", [12, 15], line(3.2, [7.6, 14.6], [10.8, 18.2]), line(3.4, [10.6, 18.4], [13.6, 13], [18, 8.6])),
  ],
  regal: () => [
    still(box("papier", 1.6, 2.4, 22.4, 21.4), box("neben", 4.2, 5, 10.6, 11, 1.4), line(2, [2, 12.2], [22, 12.1]), line(2, [12.2, 2.8], [12.1, 21])),
    part("zettel", [17.2, 20.6], blob("haupt", 17.2, 16.8, 3.2, 3.1, 1.7)), still(line(1.8, [5, 20.4], [5.1, 15.2]), line(1.8, [8.2, 20.4], [8.3, 14.6])),
  ],
  ball: () => [
    still(line(1.9, [4.6, 22.2], [19.4, 22.1])),
    part("zettel", [12, 21.6], blob("papier", 12, 12, 9.2, 9.1, 2.1), form("haupt", [[[12, 8], [16, 10.9]], [[16, 10.9], [14.5, 15.6]], [[14.5, 15.6], [9.5, 15.6]], [[9.5, 15.6], [8, 10.9]], [[8, 10.9], [12, 8]]], 1.6), line(1.6, [12, 8], [12, 3.4]), line(1.6, [16, 10.9], [20.4, 9.4]), line(1.6, [14.5, 15.6], [17.2, 19.2]), line(1.6, [9.5, 15.6], [6.8, 19.2]), line(1.6, [8, 10.9], [3.6, 9.4])),
  ],
  hantel: () => [
    part("boden", [12, 21.6], line(2, [5, 21.8], [19, 21.6])),
    part("hantel", [12, 12], line(2.8, [7.6, 12], [16.4, 12]), box("neben", 0.8, 8.6, 3.8, 15.4, 1.8), box("neben", 20.2, 8.6, 23.2, 15.4, 1.8), box("haupt", 3.8, 5.6, 8.2, 18.2), box("haupt", 15.8, 5.6, 20.2, 18.2)),
  ],
  pad: () => [
    part("pad", [12, 13], form("haupt", [[[6.8, 6], [12, 6.8], [17.2, 6], [21.2, 8.8], [23, 17], [20.6, 19.4], [17.4, 17.6], [15, 14.8]], [[15, 14.8], [9, 14.8]], [[9, 14.8], [6.6, 17.6], [3.4, 19.4], [1, 17], [2.8, 8.8], [6.8, 6]]]), line(1.9, [5.4, 11], [9.8, 10.9]), line(1.9, [7.6, 8.8], [7.6, 13])),
    part("taste", [15.6, 12], dot(15.5, 12, 1.5)), part("taste2", [18.4, 9.8], dot(18.5, 9.7, 1.5)),
  ],
  monitor: () => [
    still(line(2.6, [12, 17], [12, 21]), line(2.3, [7, 21.3], [17, 21.2]), box("haupt", 0.8, 2.4, 23.2, 17.2)), part("treffer", [16.4, 8.8], blob("papier", 16.4, 8.8, 2.4, 2.4, 1.5)),
    part("ziel", [8, 11], { ink: pull(1.7, arc(8, 11, 3, 3, -1.9, 6.4)) }, line(1.6, [8, 5.6], [8, 8.2]), line(1.6, [8, 13.8], [8, 16.2]), line(1.6, [2.8, 11], [5.2, 11]), line(1.6, [10.8, 11], [13.2, 11])),
  ],
} satisfies Record<string, () => Part[]>;
export type SignName = keyof typeof SIGNS;
const arrow = (): Part[] => [still(line(3.1, [27, 12.3], [31, 12], [35.4, 12.1]), line(3, [31.6, 7.4], [34, 9.7], [36.3, 12.3]), line(3, [36.3, 11.9], [34, 14.4], [31.4, 16.8]))];

/** Der Farbstrich hinter einem Zeichen: satt angesetzt, hinten in Haare aufgerissen. */
function dab(wide: boolean): string {
  const to = wide ? 41 : 29;
  return pull(17, [[-3, 13], [to * 0.34, 12], [to * 0.66, 13.4], [to - 5, 12.6]]) + [4.6, 7.6, 10.8, 14.2, 17.4, 20.2].map((y, n) => pull(1.9 - (n % 3) * 0.4, [[to * 0.5, y + 0.6], [to - 3, y], [to + 1.4 - (n % 2) * 3.4 - (n % 3), y - 0.3]])).join("");
}
const path = (name: string, d?: string) => (d ? `<path class="${name}" d="${d}"/>` : "");
const paint = (parts: readonly Part[], rim: boolean) => parts.map(({ moves, around, pieces }) => {
  const inside = pieces.map(({ tone = "papier", body, ink }) => (rim ? path("wo-rand", body) + path("wo-rand", ink) : path(`wo-${tone}`, body) + path("wo-strich", ink))).join("");
  return moves ? `<g class="wo-teil wo-t-${moves}" style="transform-origin:${around![0]}px ${around![1]}px">${inside}</g>` : inside;
}).join("");

/** So breit ist ein Zeichen, in Einheiten des Rasters, und so hoch sind alle. */
export const WIDE = { plain: 26, arrow: 38 }, HIGH = 28;
/** Ein ganzes Zeichen als SVG: der Farbstrich, ein heller Saum, darauf die Tusche. */
export function drawSign(name: SignName, arrowed: boolean): string {
  seed = name.length * 7; const parts = SIGNS[name](), head = arrowed ? arrow() : [], group = (rim: boolean) => `<g class="wo-gestalt wo-z-${name}">${paint(parts, rim)}</g>${arrowed ? `<g class="wo-pfeil">${paint(head, rim)}</g>` : ""}`;
  return `<svg viewBox="-1 -2 ${arrowed ? WIDE.arrow : WIDE.plain} ${HIGH}" aria-hidden="true">${path("wo-fleck", dab(arrowed))}<g class="wo-gezogen">${group(true)}${group(false)}</g></svg>`;
}
