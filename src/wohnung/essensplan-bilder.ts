import { GERICHTBILDER } from "@/components/gerichtbilder";
import { f, k, O, s, WAREN, type Shape } from "@/components/waren";
import type { NeedState } from "@/lib/essen";
import type { ReplyPicture } from "@/wohnung/vertrag";

/**
 * Die Bilder im Essensplan als SVG: Gerichte, Waren und ein paar Dinge. Gezeichnet
 * wie überall: Tuschekontur, eine Grundfarbe, ein harter Schatten. Jedes Bild steht
 * einmal in einem versteckten Vorrat und wird von dort aus gezeigt, so oft man es
 * braucht. `picture` liefert ein fertiges Element, auch für die Antworten unten.
 */
const INK = "#14131c", SVG = "http://www.w3.org/2000/svg", KONTUR = 5.4;

const THINGS = {
  kuehlschrank: [k("M14 3H50V57H14Z", "#6ea58b"), f("M18 57H24V61H18ZM40 57H46V61H40Z", "#33403c"), s("M14 23H50", INK, 2.2, 0.95), s("M19.5 11V18M19.5 29V40", INK, 3, 0.99), s("M24 8H33", "#b9d8c6", 2.4, 0.9)],
  tasche: [k("M37 30L44 5C45 1.500 51 3 50.500 6.500L47 30Z", "#dd9a4e"), s("M44.500 12L48 14M43 19L47 21", "#f6d9a4", 2, 0.9), k("M17 30L13 12L20 5L25 12L26 30Z", "#5f9a7f"), s("M20 8V28", "#bfe0d2", 2, 0.9), k("M9 26H55L58 60H6Z", "#f6ead0"), s("M21 27C21 41 43 41 43 27", "#5f9a7f", 4), k("M8 48H57L57.600 54H7Z", "#5f9a7f")],
  haus: [k("M10 30L32 11L54 30V56H10Z", "#fff3d6"), k("M4 31L32 6L60 31L55 36L32 16L9 36Z", "#e5482f"), f("M26 38H38V56H26Z", "#8f5a2e")],
  haken: [s("M10 34L26 50L55 12", INK, 11, 0.99)],
  verbot: [k(O(32, 32, 26), "#fffdf6"), s(O(32, 32, 22), "#e5482f", 6, 0.99), s("M17 17L47 47", "#e5482f", 6, 0.99)],
} satisfies Record<string, readonly Shape[]>;
export type ThingPicture = keyof typeof THINGS;
/** Gewusst ist farbig, vermutet blass, was fehlt hohl. */
export type Fill = "voll" | "blass" | "hohl";
export const fillOf = (state: NeedState): Fill => (state === "da" || state === "wagen" ? "voll" : state === "vielleicht" ? "blass" : "hohl");

const outline = (shapes: readonly Shape[], width = KONTUR) => shapes.map((one) => (one[0] === "s" ? (one[4] === undefined && one[2] !== "#fff" ? `<path d="${one[1]}" fill="none" stroke-width="${one[3] + width}"/>` : "") : one[0] === "k" || one[3] === undefined ? `<path d="${one[1]}"${width ? ` stroke-width="${width}"` : ' stroke="none"'}/>` : "")).join("");
const paint = (shapes: readonly Shape[]) => shapes.map((one) => {
  if (one[0] === "s") return `<path d="${one[1]}" fill="none" stroke="${one[2]}" stroke-width="${one[3]}"${one[4] === undefined ? "" : ` opacity="${one[4]}"`} stroke-linecap="round" stroke-linejoin="round"/>`;
  if (one[0] === "f") return `<path d="${one[1]}" fill="${one[2]}"${one[3] === undefined ? "" : ` opacity="${one[3]}"`}/>`;
  return `<path d="${one[1]}" fill="${one[2]}"/><path d="${one[1]}" fill="url(#we-schatten)"/>`;
}).join("");
const full = (shapes: readonly Shape[]) => `<g fill="${INK}" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">${outline(shapes)}</g>${paint(shapes)}`;
/** Nur der Umriss auf Papier: So sieht aus, was fehlt. */
const hollow = (shapes: readonly Shape[]) => `<g fill="#8f8a7b" stroke="#8f8a7b" stroke-linecap="round" stroke-linejoin="round">${outline(shapes)}</g><g fill="#fffdf6" stroke="#fffdf6" stroke-linecap="round" stroke-linejoin="round">${outline(shapes, 0)}</g>`;
/** Die Reste: dasselbe Gericht, klein, in der Dose aus dem Kühlschrank. */
const BOX: readonly Shape[] = [k("M6 22H58L54 58H10Z", "#dcecf1")], LID: readonly Shape[] = [k("M3.5 13.5H60.5V22.5H3.5Z", "#5aa08b"), s("M9 17H30", "#bfe0d2", 2.2, 0.95)], GLASS: readonly Shape[] = [s("M11.5 28L14 52", "#fff", 3, 0.85), s("M52.5 28L50.5 44", "#fff", 2.2, 0.7)];
const rest = (shapes: readonly Shape[]) => `${full(BOX)}<g transform="translate(13.4 23.6) scale(.56)">${full(shapes)}</g>${paint(GLASS)}${full(LID)}`;

const marks: Record<string, () => string> = {};
let stock: SVGSVGElement | null = null;
/** Legt das Bild beim ersten Mal in den Vorrat. */
function keep(key: string, markup: () => string): string {
  if (!stock?.isConnected) {
    stock = document.createElementNS(SVG, "svg"); stock.setAttribute("aria-hidden", "true"); stock.setAttribute("class", "we-vorrat"); stock.setAttribute("width", "0"); stock.setAttribute("height", "0");
    stock.innerHTML = '<defs><pattern id="we-schatten" patternUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="80"><path transform="translate(8 8)" fill="rgb(20 19 28 / .17)" fill-rule="evenodd" d="M-8 -8H72V72H-8ZM47.5 32.5A30 44 20 1 0 -7.5 11.5A30 44 20 1 0 47.5 32.5Z"/></pattern></defs>';
    document.body.append(stock); for (const one of Object.keys(marks)) delete marks[one];
  }
  const id = `we-${key}`;
  if (!marks[key]) { marks[key] = markup; stock.insertAdjacentHTML("beforeend", `<symbol id="${id}" viewBox="-3 -3 70 70">${markup()}</symbol>`); }
  return id;
}
/** Dasselbe Bild auf einer Leinwand, für die Tafel in der Küche. */
export function drawOn(c: CanvasRenderingContext2D, what: ReplyPicture, x: number, y: number, size: number) {
  const shapes: readonly Shape[] = what.kind === "gericht" ? GERICHTBILDER[what.name] : WAREN[what.name], shade = new Path2D("M-8 -8H72V72H-8ZM47.5 32.5A30 44 20 1 0 -7.5 11.5A30 44 20 1 0 47.5 32.5Z");
  const put = (all: readonly Shape[]) => {
    const strength = c.globalAlpha;
    c.fillStyle = c.strokeStyle = INK;
    for (const one of all) { const path = new Path2D(one[1]); if (one[0] === "s") { if (one[4] === undefined && one[2] !== "#fff") { c.lineWidth = one[3] + KONTUR; c.stroke(path); } } else if (one[0] === "k" || one[3] === undefined) { c.lineWidth = KONTUR; c.stroke(path); c.fill(path); } }
    for (const one of all) {
      const path = new Path2D(one[1]); c.globalAlpha = strength * (one[0] === "s" ? (one[4] ?? 1) : one[0] === "f" ? (one[3] ?? 1) : 1);
      if (one[0] === "s") { c.strokeStyle = one[2]; c.lineWidth = one[3]; c.stroke(path); } else { c.fillStyle = one[2]; c.fill(path); if (one[0] === "k") { c.save(); c.clip(path); c.fillStyle = "rgb(20 19 28 / .17)"; c.fill(shade, "evenodd"); c.restore(); } }
      c.globalAlpha = strength;
    }
  };
  c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 64, size / 64); c.lineCap = c.lineJoin = "round";
  if (what.kind === "gericht" && what.rest) { put(BOX); c.save(); c.translate(13.4, 23.6); c.scale(0.56, 0.56); put(shapes); c.restore(); put(GLASS); put(LID); } else put(shapes);
  c.restore();
}
export type Shown = ReplyPicture | { kind: "ding"; name: ThingPicture };
export function picture(what: Shown, fill: Fill = "voll"): SVGSVGElement {
  const shapes: readonly Shape[] = what.kind === "gericht" ? GERICHTBILDER[what.name] : what.kind === "ware" ? WAREN[what.name] : THINGS[what.name], left = what.kind === "gericht" && what.rest === true, key = `${what.kind}-${what.name}`;
  const one = document.createElementNS(SVG, "svg"); one.setAttribute("viewBox", "0 0 70 70"); one.setAttribute("aria-hidden", "true"); one.setAttribute("class", `we-bild${fill === "voll" ? "" : ` we-${fill}`}`);
  const ids = left ? [keep(`${key}-rest`, () => rest(shapes))] : fill === "voll" ? [keep(key, () => full(shapes))] : [keep(`${key}-hohl`, () => hollow(shapes)), ...(fill === "blass" ? [keep(key, () => full(shapes))] : [])];
  one.innerHTML = ids.map((id, n) => `<use href="#${id}" width="70" height="70"${n === 1 ? ' opacity=".42"' : ""}/>`).join("");
  return one;
}
