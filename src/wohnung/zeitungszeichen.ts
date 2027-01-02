import type { SectionKey } from "@/lib/zeitung-regeln";
import { beatSign, box, dot, drawn, plain, pull, signOf, type Sign } from "@/wohnung/antwortzeichen";
import { arc } from "@/wohnung/pinsel";
import type { Topic } from "@/wohnung/zeitungsthema";

/**
 * Die Zeichen der grossen Zeitung, in derselben Tusche wie die auf den Antworten:
 * Raster 24, eine Fläche etwas verrutscht dahinter, davor der Strich. Jedes ist
 * auch mit 20 Punkten noch zu erkennen. Ein Zeichen steht neben dem Wort, nie
 * statt des Wortes. Vereinswappen und das Rote Kreuz sind geschützt, es gibt sie hier nicht.
 */

/** Drei Druckfarben für die Sachen. Gelb ist vergeben: an die Sterne und an das, was gerade läuft. */
export type Tint = "blau" | "gruen" | "orange" | "gelb" | "papier";
export type Mark = Sign & { tint: Tint };
/** Die Seiten der Zeitung: die Titelseite und die Rubriken. */
export type Page = "titel" | SectionKey;

type Draw = () => Sign;
const ring = (x: number, y: number, r: number, width = 2.4) => pull(width, ...arc(x, y, r, r, -1.9, 6.4));
const ball = (x: number, y: number, r: number): string => {
  const at = (n: number, far: number): [number, number] => { const a = -Math.PI / 2 + (n * Math.PI * 2) / 5; return [x + Math.cos(a) * r * far, y + Math.sin(a) * r * far]; }, k = r / 9.3;
  return `${ring(x, y, r, 1.4 + 1.1 * k)}M${[0, 1, 2, 3, 4].map((n) => at(n, 0.48).map((v) => v.toFixed(2)).join(" ")).join("L")}Z${[0, 1, 2, 3, 4].map((n) => pull(1 + 0.9 * k, at(n, 0.44), at(n, 0.95))).join("")}`;
};
const beat = (name: Parameters<typeof beatSign>[0]): Draw => () => { const { fill, ink } = beatSign(name); return { fill, ink }; };
const answer = (sense: Parameters<typeof signOf>[0]["sense"]): Draw => () => signOf({ sense });
/** Ein Pokal: Damit spielt man um etwas. */
const cup = (): Sign => ({ fill: "M7.4 4.4H18.4L17.6 10.4L13.6 14.2H11.8L8 10.6Z", ink: pull(2.6, [5.6, 3.6], [18.4, 3.4]) + pull(2.4, [6.6, 3.8], [7.2, 9.6], [11.8, 14]) + pull(2.4, [17.4, 3.8], [16.8, 9.6], [12.2, 14]) + pull(2, [6.4, 5.4], [2.8, 5.2], [3.2, 9.4], [7.4, 10.8]) + pull(2, [17.6, 5.4], [21.2, 5.2], [20.8, 9.4], [16.6, 10.8]) + pull(2.8, [12, 13.6], [12.1, 18.4]) + pull(3, [7, 20.4], [17, 20.2]) });

const SECTION: Record<Page, readonly [Tint, Draw]> = {
  titel: ["papier", beat("paper")],
  fussball: ["gruen", beat("sport")],
  // Das Brandenburger Tor
  inland: ["orange", () => ({ fill: plain(3.4, 4.8, 20.4, 9.4) + "M6.4 11H10.6V20H6.4ZM14.6 11H18.8V20H14.6Z", ink: pull(2.6, [6.4, 4.6], [17.6, 4.4]) + pull(3.4, [2.4, 8.6], [12, 8.2], [21.6, 8.6]) + [4.9, 9.5, 14.5, 19.1].map((x) => pull(2.2, [x, 9.4], [x + 0.1, 19.8])).join("") + pull(2.8, [2, 20.9], [22, 20.6]) + dot(12, 2.3, 1.5) })],
  ausland: ["blau", beat("world")],
  // Der Dom, und davor der Rhein
  rheinland: ["blau", () => ({ fill: "M5.4 11L8 3L10.8 11V12.4L12.8 10.6L15 12.4V11L17.6 3L20.4 11V19H5.4Z", ink: [7, 17].map((x) => pull(2, [x, 1], [x - 1.5, 5.4], [x - 2.9, 10.2]) + pull(2, [x, 1], [x + 1.5, 5.4], [x + 2.9, 10.2]) + pull(1.9, [x - 3.2, 10.4], [x + 3.2, 10.3]) + pull(2.1, [x - 2.8, 10.4], [x - 2.7, 19]) + pull(2.1, [x + 2.8, 10.4], [x + 2.7, 19]) + pull(1.5, [x, 13], [x, 16.4])).join("") + pull(1.9, [9.6, 12.6], [12, 9.8], [14.4, 12.6]) + pull(2.6, [1.6, 21.2], [5.2, 20], [8.6, 21.3], [12, 22], [15.4, 20.7], [18.8, 20], [22.4, 21.2]) })],
  wirtschaft: ["orange", beat("money")],
  wissen: ["gruen", beat("science")],
  technik: ["blau", () => ({ fill: plain(5.8, 5.8, 18.2, 18.2), ink: box(5.8, 5.8, 18.2, 18.2, 2.5) + [9.2, 14.8].map((at) => pull(2.1, [at, 1.8], [at + 0.1, 5.4]) + pull(2.1, [at, 18.8], [at + 0.1, 22.4]) + pull(2.1, [1.8, at], [5.4, at + 0.1]) + pull(2.1, [18.8, at], [22.4, at + 0.1])).join("") + box(10, 10, 14, 14, 2) })],
  sport: ["orange", cup],
  spiele: ["gruen", () => ({ fill: "M5.4 9.4L9 8.2H17L20.4 9.6L22 18.2L20 19.6L16.6 16.2H9L5.8 19.6L3.8 18.4Z", ink: pull(2.5, [8, 6.8], [12, 7], [16, 6.8], [19.2, 8.2], [21.2, 13], [21.6, 17.6], [19.6, 19.4], [17, 17.6], [15.4, 15.6], [12, 15.4], [8.6, 15.6], [7, 17.6], [4.4, 19.4], [2.4, 17.6], [2.8, 13], [4.8, 8.2], [8, 6.8]) + pull(2, [5.9, 11.2], [9.9, 11.1]) + pull(2, [7.9, 9.2], [8, 13.2]) + dot(15.2, 12.6, 1.25) + dot(17.6, 10.3, 1.25) })],
};

const TOPIC: Record<Topic, readonly [Tint, Draw]> = {
  weather: ["blau", beat("weather")],
  storm: ["blau", () => ({ fill: dot(13, 13, 7.6, 6.2), ink: pull(2.6, [2.2, 8.4], [9, 8.8], [14, 8.4], [15.8, 5.8], [13.8, 3.4], [11, 4.6]) + pull(2.7, [1.8, 12.9], [11, 13.2], [18.6, 12.8], [21.6, 9.8], [20, 6.8], [17.2, 7.4]) + pull(2.6, [4.6, 17.2], [10.6, 17.2], [14.4, 17.8], [15.2, 20.4], [13, 21.8], [10.8, 20.6]) })],
  snow: ["blau", () => ({ fill: dot(12.7, 12.7, 7.8), ink: [0, 1, 2].map((n) => { const a = (n * Math.PI) / 3 + Math.PI / 2, [c, s] = [Math.cos(a), Math.sin(a)], at = (r: number, side = 0): [number, number] => [12 + c * r - s * side, 12 + s * r + c * side]; return pull(2.2, at(-10), at(10)) + [1, -1].map((way) => pull(1.9, at(way * 9.4, 3), at(way * 6.2)) + pull(1.9, at(way * 6.2), at(way * 9.4, -3))).join(""); }).join("") })],
  heat: ["orange", () => ({ fill: dot(12.7, 12.6, 5.2), ink: ring(12, 12, 5) + Array.from({ length: 8 }, (_, n) => { const a = (n * Math.PI) / 4; return pull(2.2, [12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8], [12 + Math.cos(a) * 10.9, 12 + Math.sin(a) * 10.9]); }).join("") })],
  climate: ["orange", () => ({ fill: dot(12.6, 17.8, 3.6) + "M11.4 9.6H14.2V17H11.4Z", ink: pull(2.3, [9.4, 14.2], [9.2, 8], [9.5, 4], [12, 2.2], [14.5, 4], [14.8, 8], [14.6, 14.2]) + pull(2.4, ...arc(12, 17.4, 4.5, 4.4, -0.95, 5)) + dot(12, 17.5, 2) + pull(1.8, [12, 8.6], [12, 16]) + pull(1.8, [17.6, 5.4], [20.6, 5.3]) + pull(1.8, [17.6, 9.4], [20, 9.3]) + pull(1.8, [17.6, 13.4], [20.6, 13.3]) })],
  water: ["blau", () => ({ fill: "M3 9.6L7 8L12.6 11L18 8L22.6 9.6V21L17.6 19.6L12.6 22L7 19.6L3 21Z", ink: [7.2, 13, 18.8].map((y) => pull(2.6, [1.8, y + 0.6], [5, y - 1.6], [8.6, y], [12, y + 1.6], [15.4, y], [19, y - 1.6], [22.2, y + 0.4])).join("") })],
  train: ["orange", () => ({ fill: "M6.6 4.2H18.8L19.4 17.8H6Z", ink: pull(2.5, [5, 17.4], [4.9, 8], [6.6, 3.4], [12, 2.2], [17.4, 3.4], [19.1, 8], [19, 17.4]) + pull(2.5, [4.8, 17.2], [19.2, 17]) + pull(2.1, [5.2, 11], [18.8, 10.9]) + dot(8.6, 14, 1.35) + dot(15.4, 14, 1.35) + pull(2.3, [7.6, 18], [5, 22]) + pull(2.3, [16.4, 18], [19, 22]) + pull(1.8, [9.4, 6.4], [14.6, 6.3]) })],
  car: ["blau", () => ({ fill: "M3.4 13L7.6 11.6L10 7.8H16L18.8 11.8L22 13.4V17.6H3.2Z", ink: pull(2.5, [2, 16.6], [2.2, 12.6], [6.2, 11], [8.8, 6.8], [12, 6.2], [15.2, 6.8], [18, 11], [21.6, 12.6], [21.9, 16.6]) + pull(2.3, [9.6, 17.2], [14.4, 17.1]) + pull(2, [6.4, 11.2], [17.8, 11]) + pull(1.9, [12, 7], [12.1, 11]) + dot(6.5, 17.3, 2.9) + dot(17.5, 17.3, 2.9) })],
  plane: ["blau", () => ({ fill: "M4 11.4L13 13.8L20.6 20.8L22.6 19L16.4 10.2L21 5.4L19 3L14 7.6L5 3.4L3.4 5L10.8 10.8L7.2 14.6Z", ink: pull(4, [4.6, 19.4], [12, 12], [20.6, 3.4]) + pull(3.2, [12.6, 9.8], [7.6, 6.6], [2.6, 5.4]) + pull(3.2, [14.2, 11.4], [17.4, 16.4], [18.6, 21.4]) + pull(2.5, [6.6, 15.8], [2.6, 14.8]) + pull(2.5, [8.2, 17.4], [9.2, 21.4]) })],
  fuel: ["orange", () => ({ fill: plain(3.6, 3.2, 13.4, 20.4), ink: box(3.6, 3.2, 13.4, 20.4, 2.4) + pull(2.1, [6.2, 9.4], [10.8, 9.3]) + pull(2.1, [6.2, 6.6], [10.8, 6.5]) + pull(2.8, [2, 21], [15.2, 20.8]) + pull(2.1, [13.6, 11.6], [16.8, 12.2], [17, 17.4], [19, 19], [20.8, 17.2], [20.7, 8.8], [17, 4.6]) })],
  money: ["gruen", () => ({ fill: plain(2.2, 6.2, 21.8, 17.6), ink: box(2.2, 6.2, 21.8, 17.6, 2.4) + ring(12, 11.9, 3, 2.2) + dot(5.9, 11.9, 1.15) + dot(18.1, 11.9, 1.15) })],
  stocks: ["gruen", () => ({ fill: "M5 20.6V17L11 12L14.6 15.4L20.6 8.6V20.6Z", ink: pull(2.4, [2.9, 3], [3, 20.8]) + pull(2.4, [2.6, 20.8], [21.8, 20.6]) + pull(2.7, [5.8, 16.2], [10.2, 10.8]) + pull(2.7, [9.8, 10.8], [13.8, 14]) + pull(2.7, [13.4, 14.2], [20, 5.4]) + pull(2.4, [15.2, 5], [20.6, 4.6]) + pull(2.4, [20.4, 4.6], [20.6, 9.8]) })],
  court: ["orange", () => ({ fill: "M2.6 14.4H9.8L6.4 18.2ZM15.4 14.4H22.6L19 18.2Z", ink: pull(2.5, [12, 2.6], [12.1, 20.6]) + pull(2.5, [4, 6.6], [12, 5], [20, 6.6]) + pull(2.9, [6.8, 21], [17.2, 20.8]) + [5, 19].map((x) => pull(1.8, [x, 6.6], [x - 3, 13.6]) + pull(1.8, [x, 6.6], [x + 3, 13.6]) + pull(2.5, [x - 3.8, 13.8], [x, 17.2], [x + 3.8, 13.8])).join("") })],
  law: ["orange", () => ({ fill: dot(12.6, 12.6, 6, 9), ink: pull(2.8, [16.4, 6], [14.6, 2.9], [10.4, 2.6], [8.2, 5.2], [9.6, 8.2], [14.6, 11], [16.6, 14], [15, 16.8]) + pull(2.8, [9, 7.4], [7.2, 10.2], [9.2, 13.2], [14.2, 16], [15.8, 18.8], [13.6, 21.4], [9.4, 21], [7.6, 18]) })],
  medicine: ["gruen", () => ({ fill: "M12.8 21.4L5 13.4L4 8L8 5.2L12.8 7.8L17.6 5.2L21.8 8L20.8 13.4Z", ink: pull(2.5, [12, 6.8], [9.4, 3.8], [5, 4], [2.5, 7.8], [3.6, 12.2], [7.4, 16.8], [12, 20.8]) + pull(2.5, [12, 6.8], [14.6, 3.8], [19, 4], [21.5, 7.8], [20.4, 12.2], [16.6, 16.8], [12, 20.8]) + pull(1.9, [5.6, 11.8], [9, 11.7]) + pull(1.9, [8.8, 12], [10.8, 8.4]) + pull(1.9, [10.6, 8.4], [13.2, 15]) + pull(1.9, [13, 15], [14.8, 11.6]) + pull(1.9, [14.6, 11.7], [18.4, 11.6]) })],
  injury: ["orange", () => ({ fill: "M5.4 15.4L15.8 5L20.6 9.8L10.2 20.2Z", ink: pull(2.4, [3.4, 16.6], [2.8, 13.4], [13.4, 2.9], [16.8, 2.6], [21.4, 7.2], [21.2, 10.6], [10.6, 21.2], [7.4, 20.8], [3.4, 16.6]) + pull(1.9, [8, 8.4], [15.6, 16]) + pull(1.9, [11, 5.4], [18.6, 13]) + dot(11.6, 11, 0.95) + dot(13.2, 12.8, 0.95) })],
  space: ["blau", () => ({ fill: "M12.8 2.8L17 9V16.6H8.8V9Z", ink: pull(2.4, [12, 1.6], [8.4, 5.4], [7.4, 10.4], [8.2, 16.6]) + pull(2.4, [12, 1.6], [15.6, 5.4], [16.6, 10.4], [15.8, 16.6]) + pull(2.4, [7.8, 16.6], [16.2, 16.4]) + pull(2.3, [7.4, 11.4], [3.8, 15], [3.9, 19]) + pull(2.3, [3.8, 18.8], [8, 16.8]) + pull(2.3, [16.6, 11.4], [20.2, 15], [20.1, 19]) + pull(2.3, [20.2, 18.8], [16, 16.8]) + dot(12, 9.2, 1.9) + pull(2.6, [12, 18.4], [12.1, 22.6]) })],
  sky: ["blau", answer("evening")],
  memorial: ["orange", () => ({ fill: "M13 2.6L15.8 6.4L14.6 9.4H11.2L10 6.8Z" + plain(8, 11.6, 16, 20.4), ink: pull(2.1, [12, 1.6], [9.2, 5.4], [9.6, 8.4], [12, 9.6]) + pull(2.1, [12, 1.6], [14.8, 5.4], [14.4, 8.4], [12, 9.6]) + pull(1.7, [12, 9], [12, 12.2]) + box(8, 12, 16, 20.4, 2.3) + pull(2.8, [4.6, 21], [19.4, 20.8]) })],
  fire: ["orange", () => ({ fill: "M13 21.6C7.4 21 6.2 17 7.2 13.4L10.2 10L12.4 4.6L17 9.6L19 15C18.8 19 16.6 21.4 13 21.6Z", ink: pull(2.5, [12.4, 1.8], [12.6, 5.6], [8.2, 9.4], [5.4, 13.8], [6.4, 18.8], [11.6, 21.6]) + pull(2.5, [12.2, 1.8], [16.6, 6], [18.9, 11.4], [18.6, 17.2], [15.8, 20.6], [11.6, 21.6]) + pull(2, [12.2, 12.2], [9.6, 15.6], [10.2, 18.4], [12.2, 19.2], [14.4, 17.8], [14, 14.8], [12.2, 12.2]) })],
  police: ["blau", () => ({ fill: "M7.6 17V12.4L10.4 8.6H15L17.6 12.4V17Z", ink: pull(2.5, [6.6, 17], [6.7, 12], [9, 8.4], [12, 7.4], [15, 8.4], [17.3, 12], [17.4, 17]) + box(4, 17, 20, 20.6, 2.4) + pull(2.1, [12, 1.6], [12, 4.4]) + pull(2.1, [4, 4.2], [6, 6.4]) + pull(2.1, [20, 4.2], [18, 6.4]) + pull(2, [12, 11.4], [12.1, 15.6]) })],
  vote: ["blau", () => ({ fill: plain(3.2, 11.4, 20.8, 20.8), ink: box(3.2, 11.4, 20.8, 20.8, 2.5) + pull(2.2, [7.4, 11], [7.5, 2.6]) + pull(2.2, [7.2, 2.6], [16.8, 2.5]) + pull(2.2, [16.6, 2.6], [16.5, 11]) + pull(2, [9.8, 6.2], [11.4, 8.2]) + pull(2, [11.2, 8.4], [14.4, 4.6]) + pull(2.4, [8, 15], [16, 14.9]) })],
  power: ["orange", () => ({ fill: "M14.6 3.4L7 13.6H12.4L11.2 21.8L19.6 11H14Z", ink: pull(2.4, [13.8, 1.8], [5.4, 13.2]) + pull(2.4, [5.2, 13], [11.4, 12.8]) + pull(2.4, [11.2, 12.6], [9.6, 22]) + pull(2.4, [9.8, 22], [18.8, 10.2]) + pull(2.4, [18.8, 10.4], [12.9, 10.5]) + pull(2.4, [12.8, 10.6], [13.9, 1.8]) })],
  fireworks: ["orange", () => ({ fill: plain(5.6, 10, 14.4, 21), ink: box(5.6, 10, 14.4, 21, 2.5) + pull(2, [5.8, 13.6], [14.2, 13.5]) + pull(2, [5.8, 17.6], [14.2, 17.5]) + pull(2, [10, 9.8], [10.2, 6.4], [13.6, 5.2]) + Array.from({ length: 6 }, (_, n) => { const a = (n * Math.PI) / 3 + 0.5, [c, s] = [Math.cos(a), Math.sin(a)]; return pull(1.9, [17.6 + c * 2, 5.2 + s * 2], [17.6 + c * 4.9, 5.2 + s * 4.9]); }).join("") })],
  school: ["blau", answer("read")],
  film: ["papier", () => ({ fill: plain(2.8, 10.4, 21.2, 20.6), ink: box(2.8, 10.4, 21.2, 20.6, 2.5) + pull(2.3, [2.8, 9.8], [20.4, 4.8]) + pull(2.2, [2.2, 6.6], [19.6, 1.8]) + pull(2.2, [2.4, 6.4], [3, 10]) + pull(2.2, [19.6, 1.8], [20.5, 5]) + pull(2.3, [7.6, 5.4], [10, 7.8]) + pull(2.3, [13, 3.8], [15.4, 6.2]) })],
  music: ["orange", answer("dance")],
  phone: ["blau", () => ({ fill: plain(6.2, 2.4, 17.8, 21.4), ink: box(6.2, 2.4, 17.8, 21.4, 2.6) + pull(2, [10.2, 5.4], [13.8, 5.3]) + dot(12, 18, 1.35) })],
  robot: ["gruen", () => ({ fill: plain(4, 7.8, 20, 19.6), ink: box(4, 7.8, 20, 19.6, 2.5) + pull(2.2, [12, 7.6], [12.1, 3.8]) + dot(12, 2.9, 1.6) + dot(8.7, 12.2, 1.6) + dot(15.3, 12.2, 1.6) + pull(2, [8.6, 16.2], [15.4, 16.1]) + pull(2.3, [1.6, 12], [1.7, 15.6]) + pull(2.3, [22.4, 12], [22.3, 15.6]) })],
  lock: ["orange", () => ({ fill: plain(4.4, 10.8, 19.6, 20.8), ink: box(4.4, 10.8, 19.6, 20.8, 2.6) + pull(2.5, [7.4, 10.6], [7.3, 6.6], [9, 3.4], [12, 2.4], [15, 3.4], [16.7, 6.6], [16.6, 10.6]) + dot(12, 14.8, 1.7) + pull(2.2, [12, 15], [12.1, 18.2]) })],
  animal: ["orange", () => ({ fill: dot(12.8, 16.6, 5.6, 4.8), ink: "M12 11.2C15.6 11.2 18.4 15.4 17.4 18.6C16.5 21.3 14 20.4 12 20.4S7.5 21.3 6.6 18.6C5.6 15.4 8.4 11.2 12 11.2Z" + dot(4.6, 10.6, 1.9, 2.5) + dot(9, 5.4, 2, 2.8) + dot(15, 5.4, 2, 2.8) + dot(19.4, 10.6, 1.9, 2.5) })],
  ski: ["blau", () => ({ fill: "M2 21L9 13.6L13.6 16.4L22.4 21.8Z", ink: dot(15.2, 4.4, 2.4) + pull(3, [13.8, 7.6], [8.8, 11.8]) + pull(2.8, [8.8, 11.6], [13.4, 13.8], [11.4, 17.6]) + pull(2.5, [1.8, 15.6], [9, 18.4], [17, 20.8], [21.4, 21], [22.6, 18.8]) + pull(2, [13.2, 8.6], [17.2, 10.6], [20, 17]) })],
  tennis: ["gruen", () => { const at = (u: number, v: number): [number, number] => [9 + u * 0.78 + v * 0.62, 9 - u * 0.62 + v * 0.78]; return { fill: dot(9.8, 9.8, 6.4), ink: pull(2.4, ...arc(0, 0, 5.4, 7.6, -1.9, 6.4).map(([u, v]) => at(u, v))) + [-1.9, 1.9].map((u) => pull(1.5, at(u, -6.4), at(u, 6.4))).join("") + [-3.4, 0, 3.4].map((v) => pull(1.5, at(-4.8, v), at(4.8, v))).join("") + pull(3.3, at(0, 7.8), at(0, 16.4)) + dot(19.6, 5.4, 2.3) }; }],
  race: ["papier", () => ({ fill: plain(5, 3.4, 20.6, 14), ink: pull(2.7, [4.2, 2], [4.3, 22.2]) + pull(2.2, [4.2, 3.2], [20.6, 3.1]) + pull(2.2, [20.4, 3.2], [20.5, 14]) + pull(2.2, [20.6, 14], [4.4, 14.1]) + "M9.6 3.4H15V7H9.6ZM4.6 7H9.6V10.6H4.6ZM15 7H20.4V10.6H15ZM9.6 10.6H15V14H9.6Z" })],
  darts: ["gruen", () => ({ fill: dot(11.2, 14, 7.6), ink: ring(10.4, 13.6, 8, 2.4) + ring(10.4, 13.6, 3.8, 2) + pull(2.2, [10.4, 13.6], [19.4, 4.6]) + "M15.8 8.2L16.6 4L20.2 .6L20.6 3.4L23.4 3.8L20 7.4Z" })],
  bike: ["gruen", () => ({ fill: dot(6.2, 16.4, 4) + dot(19, 16.4, 4), ink: ring(5.6, 15.8, 4.2, 2.2) + ring(18.4, 15.8, 4.2, 2.2) + pull(2, [5.6, 15.8], [9.4, 8.6]) + pull(2, [9.2, 8.8], [16, 8.6]) + pull(2, [5.6, 15.8], [11.8, 15.8]) + pull(2, [11.8, 15.8], [16, 8.6]) + pull(2, [18.4, 15.8], [15.4, 5.4]) + pull(2.1, [15.2, 5.4], [18.6, 4.8]) + pull(2.3, [7.2, 6.8], [11, 6.7]) })],
  basketball: ["orange", () => ({ fill: dot(12.9, 12.8, 9), ink: ring(12, 12, 9.4, 2.5) + pull(1.9, [2.8, 12], [21.2, 11.9]) + pull(1.9, [12, 2.8], [12.1, 21.2]) + pull(1.9, [5.4, 5.6], [8.4, 9.2], [8.5, 14.8], [5.4, 18.6]) + pull(1.9, [18.6, 5.6], [15.6, 9.2], [15.5, 14.8], [18.6, 18.6]) })],
  transfer: ["gruen", () => ({ fill: plain(4, 5.4, 20, 9.4) + plain(4, 13.6, 20, 17.6), ink: pull(3, [3, 8], [19.6, 7.8]) + pull(2.8, [15.6, 3.6], [20.6, 7.9]) + pull(2.8, [20.6, 7.7], [15.8, 12]) + pull(3, [21, 16.4], [4.4, 16.2]) + pull(2.8, [8.4, 12.2], [3.4, 16.3]) + pull(2.8, [3.4, 16.1], [8.2, 20.6]) })],
  whistle: ["orange", () => ({ fill: dot(9.2, 15, 5.6) + "M9 9.4H21.4V13.4H13Z", ink: pull(2.5, ...arc(8.6, 14.4, 6.2, 6, -1.4, -4.9)) + pull(2.5, [8.4, 8.4], [21.8, 8.2]) + pull(2.3, [21.6, 8.2], [21.7, 12.8]) + pull(2.4, [21.8, 12.8], [14.6, 13.2]) + dot(8.6, 14.4, 1.9) + pull(2, [14.6, 1.8], [14.2, 5]) + pull(2, [9.6, 2.6], [10.8, 5.4]) + pull(2, [19.4, 2.6], [17.6, 5.2]) })],
  goal: ["gruen", () => ({ fill: plain(2.6, 4.4, 21.2, 19), ink: pull(2.8, [2.2, 20.6], [2.3, 4]) + pull(2.8, [1.9, 4], [22.1, 3.8]) + pull(2.8, [21.7, 3.8], [21.8, 20.6]) + [7.2, 12, 16.8].map((x) => pull(1.3, [x, 5], [x, 12.4])).join("") + pull(1.3, [3.4, 8.6], [20.6, 8.5]) + `M12 11.6A5.4 5.4 0 1 0 12 22.4A5.4 5.4 0 1 0 12 11.6Z` })],
};

/** Was beim Fussball vorkommt. */
export type FootballSign = "goal" | "penalty" | "own" | "live" | "up" | "down" | "champions" | "europe" | "playoff" | "drop" | "win" | "draw" | "loss" | "club" | "table" | "round";
const FOOTBALL: Record<FootballSign, readonly [Tint, Draw]> = {
  goal: ["gruen", () => ({ fill: dot(12.9, 12.9, 8.6), ink: ball(12, 12, 9.3) })],
  // Vom Punkt: das Tor, und davor liegt der Ball.
  penalty: ["gruen", () => ({ fill: plain(2.8, 3.2, 21, 12.4), ink: pull(2.5, [2.6, 13.4], [2.7, 2.6]) + pull(2.5, [2.2, 2.7], [21.8, 2.5]) + pull(2.5, [21.3, 2.5], [21.4, 13.4]) + [7.4, 12, 16.6].map((x) => pull(1.2, [x, 3.6], [x, 12.4])).join("") + pull(1.2, [3.4, 7.6], [20.6, 7.5]) + pull(2.3, [0.8, 13.6], [23.2, 13.4]) + dot(12, 19, 3.9) })],
  // Zurück ins eigene Tor
  own: ["orange", () => ({ fill: dot(8.8, 15.4, 5.6), ink: ring(8.2, 14.8, 6, 2.3) + dot(8.2, 14.8, 2.1) + pull(2.6, [20.8, 19.6], [21.6, 12], [18.6, 6.4], [12.4, 4.4]) + pull(2.5, [15.6, 1], [11.6, 4.2]) + pull(2.5, [11.6, 4.2], [15, 8.2]) })],
  live: ["gelb", () => ({ fill: dot(15, 12.9, 6.6), ink: ball(14.4, 12, 7.4) + pull(2.2, [5.6, 6.4], [1.6, 6.5]) + pull(2.3, [5, 12], [0.8, 12.1]) + pull(2.2, [5.6, 17.6], [2, 17.7]) })],
  up: ["gruen", () => ({ fill: "M13 4.4L20.4 13H16V21H10V13H5.4Z", ink: pull(3.6, [12, 21.6], [12.1, 4.6]) + pull(3.4, [4.4, 11.8], [12.2, 3.2]) + pull(3.4, [11.8, 3.2], [19.6, 11.8]) })],
  down: ["orange", () => ({ fill: "M13 21L20.4 12H16V4H10V12H5.4Z", ink: pull(3.6, [12, 2.4], [12.1, 19.4]) + pull(3.4, [4.4, 12.2], [12.2, 20.8]) + pull(3.4, [11.8, 20.8], [19.6, 12.2]) })],
  champions: ["orange", cup],
  // Der Sternenkreis
  europe: ["blau", () => ({ fill: dot(12.9, 12.8, 9), ink: ring(12, 12, 9.6, 2.3) + Array.from({ length: 8 }, (_, n) => { const a = (n * Math.PI) / 4; return dot(12 + Math.cos(a) * 5.4, 12 + Math.sin(a) * 5.4, 1.25); }).join("") })],
  playoff: ["papier", () => ({ fill: "", ink: pull(3, [7, 20], [7.1, 5.2]) + pull(2.8, [2, 9.6], [7.2, 3.8]) + pull(2.8, [6.8, 3.8], [12, 9.6]) + pull(3, [17, 4], [17.1, 18.8]) + pull(2.8, [12, 14.4], [17.2, 20.2]) + pull(2.8, [16.8, 20.2], [22, 14.4]) })],
  // Die Treppe hinunter
  drop: ["orange", () => ({ fill: "M3 6.6H9.4V12.6H15.8V18.6H22V22H3Z", ink: pull(2.7, [1.6, 5.8], [8.4, 5.6]) + pull(2.7, [8, 5.4], [8.1, 12]) + pull(2.7, [7.8, 11.9], [14.8, 11.7]) + pull(2.7, [14.4, 11.5], [14.5, 18.1]) + pull(2.7, [14.2, 18], [22.4, 17.8]) + pull(2.5, [13.4, 1.8], [20.6, 8.8]) + pull(2.5, [20.8, 3.6], [21, 9.6]) + pull(2.5, [15.2, 9.3], [21.2, 9.3]) })],
  win: ["gruen", () => ({ fill: plain(1.2, 1.2, 21.8, 21.8), ink: pull(4.2, [4.6, 12.4], [9.6, 18.2]) + pull(4.6, [9.2, 18.6], [13.4, 11.6], [20, 5.2]) })],
  draw: ["papier", () => ({ fill: plain(1.2, 1.2, 21.8, 21.8), ink: pull(4.4, [4.8, 12.2], [19.4, 11.9]) })],
  loss: ["orange", () => ({ fill: plain(1.2, 1.2, 21.8, 21.8), ink: pull(4.2, [5.2, 5.6], [18.8, 18.6]) + pull(4.2, [18.6, 5.4], [5.4, 18.8]) })],
  // Ein Trikot ohne Farbe und ohne Wappen: Welches es ist, sagt der Name.
  club: ["gruen", () => ({ fill: "M7.4 6H10L12.8 8L15.6 6H18.2L22.2 10.4L19.4 13L18 12V21.4H7.6V12L6.2 13L3.4 10.4Z", ink: pull(2.3, [8.6, 3.4], [10, 5.8], [12, 6.6], [14, 5.8], [15.4, 3.4]) + pull(2.3, [8.8, 3.3], [5.6, 4.6], [1.9, 9.6]) + pull(2.3, [1.9, 9.4], [5.4, 12.8]) + pull(2.3, [5.2, 12.8], [7, 11]) + pull(2.3, [6.7, 10.6], [6.8, 20.8]) + pull(2.5, [6.6, 20.8], [17.4, 20.6]) + pull(2.3, [17.2, 20.8], [17.3, 10.6]) + pull(2.3, [17, 11], [18.8, 12.8]) + pull(2.3, [18.6, 12.8], [22.1, 9.4]) + pull(2.3, [22.1, 9.6], [18.4, 4.6], [15.2, 3.3]) })],
  table: ["orange", () => ({ fill: plain(8.4, 6.6, 15.6, 20.6), ink: box(8.4, 6.4, 15.6, 20.6, 2.4) + pull(2.4, [8.2, 12], [2.2, 12.1]) + pull(2.4, [2.3, 11.8], [2.4, 20.8]) + pull(2.4, [2, 20.6], [22, 20.5]) + pull(2.4, [15.8, 14.8], [21.8, 14.7]) + pull(2.4, [21.6, 14.6], [21.7, 20.8]) + pull(2.1, [11.2, 10.4], [12.4, 9.4]) + pull(2.1, [12.3, 9.4], [12.4, 14.4]) })],
  round: ["blau", answer("day")],
};

/** Womit man die Zeitung bedient. */
export type ToolSign = "fold" | "back" | "next" | "star" | "out" | "offline" | "clock";
const TOOL: Record<ToolSign, readonly [Tint, Draw]> = {
  // Die rechte Seite legt sich auf die linke.
  fold: ["blau", () => ({ fill: plain(2.6, 7.4, 11.4, 20.6), ink: box(2.6, 7.4, 11.4, 20.6, 2.4) + pull(2.2, [11.6, 7.6], [19.6, 10.4]) + pull(2.2, [19.5, 10.2], [19.6, 21.6]) + pull(2.2, [19.8, 21.6], [11.6, 20.6]) + pull(2.3, [20.6, 7], [18.4, 3.2], [14, 2.2], [9, 3.6]) + pull(2.3, [11.4, 0.8], [8.2, 3.8]) + pull(2.3, [8.2, 3.7], [12, 6]) })],
  back: ["papier", answer("back")],
  next: ["papier", answer("next")],
  star: ["gelb", () => { const at = (n: number, r: number): [number, number] => { const a = -Math.PI / 2 + (n * Math.PI) / 5; return [12 + Math.cos(a) * r, 12.8 + Math.sin(a) * r]; }, tips = Array.from({ length: 10 }, (_, n) => at(n, n % 2 ? 4.7 : 10.6)); return { fill: `M${tips.map(([x, y]) => `${(x + 0.5).toFixed(2)} ${(y + 0.5).toFixed(2)}`).join("L")}Z`, ink: tips.map((from, n) => pull(2.2, from, tips[(n + 1) % 10])).join("") }; }],
  // Hinaus: Das steht beim Sender und öffnet sich dort.
  out: ["papier", () => ({ fill: "", ink: pull(2.7, [10.4, 4.6], [3.4, 4.7]) + pull(2.7, [3.6, 4.4], [3.7, 20.6]) + pull(2.7, [3.4, 20.4], [19.4, 20.3]) + pull(2.7, [19.3, 20.6], [19.4, 13.4]) + pull(3, [9.6, 14.4], [20.4, 3.6]) + pull(2.9, [13.6, 3.2], [21, 3]) + pull(2.9, [20.8, 3], [20.9, 10.4]) })],
  offline: ["papier", () => ({ fill: "", ink: pull(2.6, [2.2, 9.4], [6.8, 5.8], [12, 4.6], [17.2, 5.8], [21.8, 9.4]) + pull(2.6, [6.2, 14], [12, 11], [17.8, 14]) + dot(12, 18.6, 2.1) + pull(2.8, [4, 21], [20, 2.6]) })],
  clock: ["papier", answer("clock")],
};

const made = new Map<string, Mark>();
function take(shelf: string, name: string, [tint, draw]: readonly [Tint, Draw]): Mark {
  const key = `${shelf} ${name}`, known = made.get(key); if (known) return known;
  let seed = 7; for (const letter of key) seed = (seed * 31 + letter.charCodeAt(0)) % 997;
  const { fill, ink } = drawn(seed, draw), mark = { fill, ink, tint }; made.set(key, mark); return mark;
}
export const pageSign = (page: Page): Mark => take("page", page, SECTION[page]);
export const topicSign = (topic: Topic): Mark => take("topic", topic, TOPIC[topic]);
export const footballSign = (name: FootballSign): Mark => take("football", name, FOOTBALL[name]);
export const toolSign = (name: ToolSign): Mark => take("tool", name, TOOL[name]);
/** Die Uhr vor einem Spiel zeigt, wann es losgeht. */
export function kickoffSign(time: string): Mark {
  const [hour, minute] = time.split(":").map(Number), hand = (turn: number, long: number, width: number) => { const a = turn * 2 * Math.PI - Math.PI / 2; return pull(width, [12, 12], [12 + Math.cos(a) * long, 12 + Math.sin(a) * long]); };
  return take("kickoff", time, ["papier", () => ({ fill: dot(12.9, 12.8, 9), ink: ring(12, 12, 9.4, 2.4) + hand((hour + minute / 60) / 12, 4.6, 2.3) + hand(minute / 60, 6.9, 1.9) + dot(12, 12, 1.3) })]);
}
/** Das Kalenderblatt trägt die Nummer des Spieltags. */
export function roundSign(round: number): Mark { const { fill, ink } = signOf({ sense: "day", day: "2000-01-01" }); return { fill, ink, number: String(round), tint: "blau" }; }

export const ALL_SIGNS = { page: Object.keys(SECTION) as Page[], topic: Object.keys(TOPIC) as Topic[], football: Object.keys(FOOTBALL) as FootballSign[], tool: Object.keys(TOOL) as ToolSign[] };

const NS = "http://www.w3.org/2000/svg";
/** Als Bild für die Seite. Vorgelesen wird es nie: Was es bedeutet, steht immer daneben. */
export function picture({ fill, ink, number, tint }: Mark, name = ""): SVGSVGElement {
  const one = document.createElementNS(NS, "svg"), path = (kind: string, d: string) => { const it = document.createElementNS(NS, "path"); it.setAttribute("class", kind); it.setAttribute("d", d); one.append(it); };
  one.setAttribute("viewBox", "0 0 24 24"); one.setAttribute("aria-hidden", "true"); one.setAttribute("class", `zz zz-${tint}${name && ` ${name}`}`);
  if (fill) path("zz-farbe", fill);
  path("zz-tusche", ink);
  if (number) { const text = document.createElementNS(NS, "text"); text.setAttribute("x", "12"); text.setAttribute("y", "17.5"); text.textContent = number; one.append(text); }
  return one;
}
