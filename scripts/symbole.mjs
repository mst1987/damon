// Zeichnet die App-Symbole beider Figuren neu:  node scripts/symbole.mjs
// Umrisse und Farben kommen aus derselben Datei wie Figur und Logo.
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

import {
  ANT, GLASS, GLASS_DARK, GLASS_LIGHT, GLOW, HEAD_BOX, HORN, HORN_SHADE, HOT, INK, PLATE, RED, RED_DARK, SCREEN, SKIN, SKIN_DARK, SKIN_SIDE,
} from "../src/components/kopf.ts";

// Der weisse Rand hebt die dunkle Kontur vom Grund ab, wie bei einem Aufkleber.
const sticker = (shapes) => `<g fill="#fff" stroke="#fff" stroke-width="17" stroke-linejoin="round">${shapes}</g>`;

// --- Damon -------------------------------------------------------------------

const MIRROR = 'transform="translate(214 0) scale(-1 1)"';
const face = (light, dark) => `
  <path d="M79 69L98 86L79 103" fill="none" stroke="${light}" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="115" y="64" width="23" height="44" rx="4.5" fill="${dark}"/>`;
const horn = `<path d="${HORN}" fill="${RED}"/><g clip-path="url(#h)"><path d="${HORN_SHADE}" fill="${RED_DARK}"/></g>
  <path d="${HORN}" fill="none" stroke="${INK}" stroke-width="5.4" stroke-linejoin="round"/>`;
const damon = `
  <clipPath id="h"><path d="${HORN}"/></clipPath><clipPath id="p"><path d="${PLATE}"/></clipPath><clipPath id="s"><path d="${SCREEN}"/></clipPath>
  ${sticker(`<path d="${HORN}"/><path d="${HORN}" ${MIRROR}/><path d="${PLATE}"/><path d="${PLATE}" transform="translate(8 3.5)"/>`)}${horn}<g ${MIRROR}>${horn}</g>
  <path d="${PLATE}" transform="translate(8 3.5)" fill="${SKIN_SIDE}" stroke="${INK}" stroke-width="5.4"/>
  <path d="${PLATE}" fill="${SKIN_DARK}"/><g clip-path="url(#p)"><path d="${PLATE}" fill="${SKIN}" transform="translate(-4.5 -6)"/></g>
  <path d="M52.5 72C53.6 57 60 49.5 74 47.8M83 46.7L92 46" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>
  <path d="${PLATE}" fill="none" stroke="${INK}" stroke-width="5.4"/>
  <path d="${SCREEN}" fill="${GLASS_DARK}"/><g clip-path="url(#s)"><path d="${SCREEN}" fill="${GLASS}" transform="translate(3.5 5)"/>
  <path d="M118 44H141L97 128H74ZM148 44H154L110 128H104Z" fill="${GLASS_LIGHT}" opacity=".55"/></g>
  <path d="${SCREEN}" fill="none" stroke="${INK}" stroke-width="4.4"/>${face(GLOW, HOT)}<rect x="119" y="68.5" width="7" height="12.5" rx="3" fill="#fff"/>`;

// --- Die Ameise --------------------------------------------------------------

const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const both = (drawing) => `${drawing}<g transform="translate(200 0) scale(-1 1)">${drawing}</g>`;
const feeler = ANT.shaft + ANT.whip;
const ant = `
  <clipPath id="p"><path d="${ANT.head}"/></clipPath>
  ${sticker(`<path d="${ANT.head}"/>`)}${both(line(feeler, "#fff", 29) + line(ANT.club, "#fff", 32))}
  <path d="${ANT.head}" fill="${ANT.dark}"/><g clip-path="url(#p)"><path d="${ANT.head}" fill="${ANT.base}" transform="translate(-4 -7)"/></g>
  ${line(ANT.shine, "#fff", 4.6)}<path d="${ANT.head}" fill="none" stroke="${INK}" stroke-width="5.4"/>
  ${both(line(feeler, INK, 16) + line(ANT.club, INK, 19) + line(feeler, ANT.base, 6.4) + line(ANT.club, ANT.leg, 9.4))}
  ${both(`<ellipse cx="60.5" cy="107.5" rx="9" ry="6.2" fill="${ANT.blush}"/>`)}
  ${[70, 130].map((x) => `<g transform="translate(${x} 85)"><ellipse rx="15.5" ry="19.5" fill="${INK}"/><path d="M-11.8 5.5A12 15 0 0 0 11.8 5.5Q0 12.5 -11.8 5.5Z" fill="${ANT.eye}"/><ellipse cx="-4" cy="-7.5" rx="6.4" ry="7.6" fill="#fff"/><circle cx="5.8" cy="7.8" r="3.2" fill="#fff"/></g>`).join("")}
  ${line("M90 104Q100 114 110 104", INK, 4.6)}`;

// --- Symbole -----------------------------------------------------------------

/** Konzentrationslinien: Keile vom Rand zur Mitte. */
const rays = Array.from({ length: 22 }, (_, index) => {
  const angle = (index / 22) * 2 * Math.PI, half = index % 2 ? 0.062 : 0.09, inner = index % 3 ? 27 : 33;
  const at = (a, r) => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
  return `M${at(angle, inner)}L${at(angle - half, 76)}L${at(angle + half, 76)}Z`;
}).join("");

/** Der Kopf sitzt mittig und nimmt `scale` der Breite ein. */
const icon = ({ head, box: { x, y, size }, ground: [dark, light] }, scale, radius) => {
  const factor = (100 / size) * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><clipPath id="k"><rect width="100" height="100" rx="${radius}"/></clipPath>
  <g clip-path="url(#k)"><rect width="100" height="100" fill="${dark}"/><path d="${rays}" fill="${light}"/></g>
  <g transform="translate(50 50) scale(${factor.toFixed(4)}) translate(${-(x + size / 2)} ${-(y + size / 2)})">${head}</g></svg>`;
};

const png = (svg, size, path) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(path);

async function draw(figure, folder, vector) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(vector, icon(figure, 0.78, 23));
  await Promise.all([
    png(icon(figure, 0.78, 23), 192, `${folder}/icon-192.png`),
    png(icon(figure, 0.78, 23), 512, `${folder}/icon-512.png`),
    png(icon(figure, 0.56, 0), 512, `${folder}/maskable-512.png`),
    png(icon(figure, 0.72, 0), 180, `${folder}/apple-180.png`),
  ]);
}

// Android nimmt vom Badge nur die Deckkraft: Gesicht als Loch in der Fläche. In der Statusleiste bleibt es für beide Figuren Damons Kopf.
const { x, y, size: box } = HEAD_BOX;
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${box} ${box}"><mask id="m" maskUnits="userSpaceOnUse" x="0" y="-40" width="220" height="220"><rect x="0" y="-40" width="220" height="220" fill="#fff"/>${face("#000", "#000")}</mask><g mask="url(#m)" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"><path d="${HORN}"/><path d="${HORN}" ${MIRROR}/><path d="${PLATE}"/></g></svg>`;

await draw({ head: damon, box: HEAD_BOX, ground: ["#ff8a5c", "#ffd9a8"] }, "public/icons", "public/icon.svg");
await draw({ head: ant, box: ANT.box, ground: ["#8d6be0", "#cdb8ff"] }, "public/icons/ameise", "public/icons/ameise/icon.svg");
await png(badge, 96, "public/icons/badge-96.png");
