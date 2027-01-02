/**
 * Malt eine Seite der grossen Zeitung ab, so wie sie gerade dasteht. Ein Blatt, das
 * sich biegt, besteht aus vielen Streifen: Trüge jeder eine Kopie der ganzen Seite
 * mit sich, stünde vor jedem Umblättern alles einen Moment still. Ein Bild lässt sich
 * zerschneiden und kostet nichts. Gemalt wird nur, was in `zeitung.css` vorkommt.
 */
type Brush = CanvasRenderingContext2D;
type Box = { left: number; top: number; width: number; height: number };

const shapes = new Map<string, Path2D>(), ascents = new Map<string, number>();
const shapeOf = (d: string) => { let one = shapes.get(d); if (!one) shapes.set(d, (one = new Path2D(d))); return one; };
const visible = (color: string) => color !== "none" && color !== "transparent" && !/^rgba\(.*, 0\)$/.test(color);

export function canvasOf(width: number, height: number, sharp: number): readonly [HTMLCanvasElement, Brush] {
  const one = document.createElement("canvas"); one.width = Math.round(width * sharp); one.height = Math.round(height * sharp); one.style.cssText = `width:${width}px;height:${height}px`;
  return [one, one.getContext("2d", { willReadFrequently: true })!];
}
export const sharpness = () => Math.min(2, devicePixelRatio || 1);

function cut(c: Brush, { left, top, width, height }: Box, path: string) {
  const points = [...path.matchAll(/(-?[\d.]+)(%|px)\s+(-?[\d.]+)(%|px)/g)]; if (points.length < 3) return;
  c.beginPath(); for (const [, x, xUnit, y, yUnit] of points) c.lineTo(left + (xUnit === "%" ? (width * Number(x)) / 100 : Number(x)), top + (yUnit === "%" ? (height * Number(y)) / 100 : Number(y))); c.closePath(); c.clip();
}
function frame(c: Brush, { left, top, width, height }: Box, style: CSSStyleDeclaration) {
  const line = (side: "Top" | "Right" | "Bottom" | "Left") => (style[`border${side}Style`] === "none" ? 0 : parseFloat(style[`border${side}Width`]) || 0), [t, r, b, l] = [line("Top"), line("Right"), line("Bottom"), line("Left")];
  if (t) { c.fillStyle = style.borderTopColor; c.fillRect(left, top, width, t); } if (b) { c.fillStyle = style.borderBottomColor; c.fillRect(left, top + height - b, width, b); }
  if (l) { c.fillStyle = style.borderLeftColor; c.fillRect(left, top, l, height); } if (r) { c.fillStyle = style.borderRightColor; c.fillRect(left + width - r, top, r, height); }
  // Der dicke Strich unter dem gewählten Knopf.
  const bar = /^(rgba?\([^)]*\)) 0px -([\d.]+)px 0px 0px inset$/.exec(style.boxShadow); if (bar) { c.fillStyle = bar[1]; c.fillRect(left + l, top + height - b - Number(bar[2]), width - l - r, Number(bar[2])); }
}
/** `ends`: Hier hört der Kasten auf. Was nicht mehr hineinpasst, kürzt der Satz mit „…“ ab, und das muss auch auf dem Bild so stehen, sonst springt es beim Landen. */
function write(c: Brush, node: Text, style: CSSStyleDeclaration, range: Range, dx: number, dy: number, ends?: { right: number; bottom: number }) {
  const { data } = node; if (!data.trim()) return;
  range.selectNodeContents(node); const lines = range.getClientRects(); if (lines.length === 0) return;
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`; c.font = font; c.fillStyle = style.color; c.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  let up = ascents.get(font); if (up === undefined) ascents.set(font, (up = Math.round(c.measureText("M").fontBoundingBoxAscent)));
  const put = (text: string, { left, top, width }: DOMRect) => {
    // Im Satz stehen Ziffern untereinander, auf der Leinwand nicht: Die Breite kommt deshalb immer aus dem Satz.
    const own = c.measureText(text).width, k = own > 0 ? width / own : 1; if (Math.abs(k - 1) < 0.004) return c.fillText(text, left + dx, top + dy + up!);
    c.save(); c.translate(left + dx, top + dy + up!); c.scale(k, 1); c.fillText(text, 0, 0); c.restore();
  };
  if (lines.length === 1 && data.trim() === data) return put(data, lines[0]);
  const spans = (from: number, to: number) => { range.setStart(node, from); range.setEnd(node, to); return range.getClientRects()[0] as DOMRect | undefined; };
  const words = [...data.matchAll(/\S+/g)].flatMap(({ index, 0: text }) => { const at = spans(index, index + text.length); return at && !(ends && at.top + at.height / 2 > ends.bottom) ? [{ index, text, at }] : []; });
  const last = words[words.length - 1]; if (!ends || !last) return words.forEach(({ text, at }) => put(text, at));
  // In der letzten Zeile weicht so viel, bis die drei Punkte Platz haben.
  const room = ends.right - c.measureText("…").width + 0.5; let stop = last.index + last.text.length, edge = last.at.right;
  while (stop > 0 && edge > room) { const one = spans(stop - 1, stop); if (!one || one.top < last.at.top - 2) break; edge = one.left; stop -= 1; }
  for (const { index, text, at } of words) { if (index >= stop) break; const part = text.slice(0, stop - index); put(part, part === text ? at : spans(index, stop)!); }
  c.fillText("…", edge + dx, last.at.top + dy + up!);
}
function stamp(c: Brush, one: SVGElement, { left, top, width }: Box) {
  const k = width / 24; c.save(); c.translate(left, top); c.scale(k, k); const before = c.globalAlpha;
  for (const part of one.children) {
    const style = getComputedStyle(part); c.globalAlpha = before * Number(style.opacity); if (!visible(style.fill)) continue; c.fillStyle = style.fill;
    if (part.tagName === "path") c.fill(shapeOf(part.getAttribute("d")!)); else { c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`; c.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing; c.textAlign = "center"; c.fillText(part.textContent ?? "", Number(part.getAttribute("x")), Number(part.getAttribute("y"))); c.textAlign = "left"; }
  }
  c.restore();
}

/** `side` liegt schon im Buch: Gemalt wird, was davon gerade zu sehen ist. */
export function photograph(side: HTMLElement): HTMLCanvasElement {
  const { left: x0, top: y0, width, height } = side.getBoundingClientRect(), sharp = sharpness(), [sheet, c] = canvasOf(width, height, sharp), range = document.createRange(); c.scale(sharp, sharp);
  const paint = (one: Element) => {
    if (one.classList.contains("nur-vorlesen")) return; const place = one.getBoundingClientRect(); if (place.bottom < y0 - 4 || place.top > y0 + height + 4) return;
    const style = getComputedStyle(one), { opacity } = style; if (style.display === "none" || opacity === "0") return;
    const box: Box = { left: place.left - x0, top: place.top - y0, width: place.width, height: place.height };
    c.save(); c.globalAlpha *= Number(opacity);
    if (one instanceof SVGElement) stamp(c, one, box);
    else {
      if (style.clipPath.startsWith("polygon")) cut(c, box, style.clipPath);
      if (visible(style.backgroundColor)) { c.fillStyle = style.backgroundColor; c.fillRect(box.left, box.top, box.width, box.height); }
      if (one.classList.contains("gz-papier")) { const inner = getComputedStyle(one, "::after"), [t, r, b, l] = [inner.top, inner.right, inner.bottom, inner.left].map(parseFloat), face = { left: box.left + l, top: box.top + t, width: box.width - l - r, height: box.height - t - b }; cut(c, face, inner.clipPath); c.fillStyle = inner.backgroundColor; c.fillRect(face.left, face.top, face.width, face.height); }
      if (one.classList.contains("gz-zeilen")) { c.fillStyle = style.color; for (let y = 0; y < box.height - 4; y += 16) c.fillRect(box.left, box.top + y, box.width, 5); }
      frame(c, box, style);
      if (style.overflowY !== "visible") { c.beginPath(); c.rect(box.left, box.top, box.width, box.height); c.clip(); }
      const ends = style.webkitLineClamp !== "none" && one.scrollHeight > one.clientHeight + 1 ? place : undefined;
      for (const child of one.childNodes) if (child instanceof Text) write(c, child, style, range, -x0, -y0, ends); else if (child instanceof Element) paint(child);
    }
    c.restore();
  };
  for (const child of side.children) paint(child);
  return sheet;
}
