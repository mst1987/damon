import { AUFGABENBILDER } from "@/components/aufgabenbilder";
import { WAREN, type Shape } from "@/components/waren";
import type { Picture } from "@/wohnung/vertrag";

/**
 * Die Bilder auf den Zetteln. Was es als Tuschebild gibt (`public/wohnung/motive.webp`),
 * kommt von dort; alles andere wird aus den Zeichnungen der App gemalt, mit derselben
 * dicken Kontur.
 */

export const canvas = (width: number, height: number) => {
  const sheet = document.createElement("canvas");
  sheet.width = width; sheet.height = height;
  return sheet;
};

type Box = readonly [x: number, y: number, w: number, h: number];
const MOTIFS = {
  zahn: [34, 4, 231, 292], brot: [304, 100, 292, 196], rohr: [634, 4, 231, 292], hemd: [904, 56, 292, 240], korb: [4, 336, 292, 260], milch: [304, 363, 292, 233], apfel: [617, 304, 266, 292], tasse: [933, 304, 234, 292],
  hantel: [4, 674, 292, 222], kanne: [304, 604, 291, 292], buch: [604, 713, 292, 183], besen: [904, 609, 292, 287], telefon: [5, 904, 290, 292], brief: [304, 986, 292, 210], geschenk: [606, 904, 288, 292], rad: [904, 1004, 292, 192],
} as const satisfies Record<string, Box>;
const SIGNS = {
  topf: [4, 46, 232, 190], sonne: [253, 4, 213, 232], laptop: [484, 48, 232, 188], pad: [4, 314, 232, 162], schere: [254, 244, 212, 232], auto: [484, 342, 232, 134], koffer: [4, 513, 232, 203], pillen: [270, 484, 180, 232], kuchen: [506, 484, 188, 232],
} as const satisfies Record<string, Box>;
type Painted = keyof typeof MOTIFS | keyof typeof SIGNS;

const TASKS: Partial<Record<keyof typeof AUFGABENBILDER, Painted>> = {
  waesche: "hemd", broetchen: "brot", einkauf: "korb", telefon: "telefon", brief: "brief", sport: "hantel", auto: "auto", pflanze: "kanne", abfluss: "rohr", putzen: "besen", geschenk: "geschenk", buch: "buch", arbeit: "laptop", essen: "topf",
};
const WARES: Partial<Record<keyof typeof WAREN, Painted>> = { apfel: "apfel", milch: "milch", brot: "brot" };
/** Genauer als das Zeichen: Ein Zahnarzt ist ein Zahn, kein Pflaster. */
const WORDS: [Painted, RegExp][] = [["zahn", /zahn/i], ["rad", /\brad|fahrrad|radtour/i], ["pillen", /rezept|tablette|apotheke|medikament/i], ["kuchen", /geburtstag|kuchen/i], ["schere", /friseur|haare/i], ["koffer", /koffer|packen|reise|urlaub/i], ["tasse", /kaffee|\btee\b|café/i]];

/** Dasselbe Bild mit einem Rand aus Papier, damit es auf jedem Grund steht. Fest hineingemalt: Ein Filter im Stil würde über dem laufenden Bild jedes Mal neu gerechnet. */
export function rimmed(sheet: HTMLCanvasElement, px: number, color = "#fffdf6"): HTMLCanvasElement {
  const shade = canvas(sheet.width, sheet.height), s = shade.getContext("2d")!, out = canvas(sheet.width, sheet.height), c = out.getContext("2d")!;
  s.drawImage(sheet, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = color; s.fillRect(0, 0, shade.width, shade.height);
  for (let n = 0; n < 16; n += 1) c.drawImage(shade, px * Math.cos((n * Math.PI) / 8), px * Math.sin((n * Math.PI) / 8));
  c.drawImage(sheet, 0, 0); return out;
}
export type Atlas = { draw: (c: CanvasRenderingContext2D, picture: Picture | Painted, x: number, y: number, size: number, title?: string) => void };

const OUTLINE = 5.4, INK = "#14131c";
/** Malt eine Zeichnung der App (Raster 64) mit Tuschekontur und hartem Schatten. */
function drawShapes(c: CanvasRenderingContext2D, shapes: readonly Shape[]) {
  c.lineCap = c.lineJoin = "round"; c.fillStyle = c.strokeStyle = INK;
  for (const shape of shapes) {
    const path = new Path2D(shape[1]);
    if (shape[0] === "s") { if (shape[4] === undefined && shape[2] !== "#fff") { c.lineWidth = shape[3] + OUTLINE; c.stroke(path); } }
    else if (shape[0] === "k" || shape[3] === undefined) { c.lineWidth = OUTLINE; c.fill(path); c.stroke(path); }
  }
  for (const shape of shapes) {
    const path = new Path2D(shape[1]), [kind, , color] = shape;
    c.save();
    if (kind === "s") { c.globalAlpha *= shape[4] ?? 1; c.strokeStyle = color; c.lineWidth = shape[3]; c.stroke(path); }
    else {
      if (kind === "f") c.globalAlpha *= shape[3] ?? 1;
      c.fillStyle = color; c.fill(path);
      // Der Schatten liegt rechts und hat eine harte Kante.
      if (kind === "k") { c.clip(path); c.fillStyle = "rgba(20,19,28,.17)"; c.beginPath(); c.ellipse(20, 22, 30, 44, 0.35, 0, 7); c.rect(70, -6, -76, 76); c.fill("evenodd"); }
    }
    c.restore();
  }
}

export function createAtlas(motifs: CanvasImageSource, signs: CanvasImageSource): Atlas {
  const drawn = new Map<string, HTMLCanvasElement>();
  const vector = (key: string, shapes: readonly Shape[]) => {
    let sheet = drawn.get(key);
    if (!sheet) { sheet = canvas(288, 288); const c = sheet.getContext("2d")!; c.setTransform(4.1, 0, 0, 4.1, 12, 10); drawShapes(c, shapes); drawn.set(key, sheet); }
    return sheet;
  };
  return {
    draw(c, picture, x, y, size, title = "") {
      const name = typeof picture === "string" ? picture : ((picture.kind === "aufgabe" ? WORDS.find(([, pattern]) => pattern.test(title))?.[0] : undefined) ?? (picture.kind === "aufgabe" ? TASKS[picture.name] : WARES[picture.name]));
      if (name) {
        const from = name in MOTIFS ? motifs : signs, [sx, sy, sw, sh] = name in MOTIFS ? MOTIFS[name as keyof typeof MOTIFS] : SIGNS[name as keyof typeof SIGNS], k = size / Math.max(sw, sh);
        c.drawImage(from, sx, sy, sw, sh, x - (sw * k) / 2, y - (sh * k) / 2, sw * k, sh * k);
      } else if (typeof picture !== "string") {
        const sheet = vector(`${picture.kind}:${picture.name}`, picture.kind === "aufgabe" ? AUFGABENBILDER[picture.name] : WAREN[picture.name]);
        c.drawImage(sheet, x - size / 2, y - size / 2, size, size);
      }
    },
  };
}
