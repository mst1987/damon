// Zeichnet die App-Symbole neu:  node scripts/symbole.mjs
// Umrisse und Farben kommen aus derselben Datei wie Figur und Logo.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

import {
  GLASS, GLASS_DARK, GLASS_LIGHT, GLOW, HEAD_BOX, HORN, HORN_MIRROR, HORN_SHADE, HOT, INK, LOGO_EYES, PLATE, RED, RED_DARK, SCREEN,
  SKIN, SKIN_DARK, SKIN_SIDE,
} from "../src/components/kopf.ts";

const MIRROR = `transform="${HORN_MIRROR}"`;
const face = (light, dark, glint = "") => `
  <g transform="${LOGO_EYES}"><path d="M79 69L98 86L79 103" fill="none" stroke="${light}" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="115" y="64" width="23" height="44" rx="4.5" fill="${dark}"/>${glint}</g>`;

const horn = `<path d="${HORN}" fill="${RED}"/><g clip-path="url(#h)"><path d="${HORN_SHADE}" fill="${RED_DARK}"/></g>
  <path d="${HORN}" fill="none" stroke="${INK}" stroke-width="5.4" stroke-linejoin="round"/>`;

// Der weisse Rand hebt die dunkle Kontur vom dunklen Grund ab, wie bei einem Aufkleber.
const rim = `<g fill="#fff" stroke="#fff" stroke-width="17" stroke-linejoin="round"><path d="${HORN}"/><path d="${HORN}" ${MIRROR}/><path d="${PLATE}"/><path d="${PLATE}" transform="translate(8 3.5)"/></g>`;

const head = `
  <clipPath id="h"><path d="${HORN}"/></clipPath><clipPath id="p"><path d="${PLATE}"/></clipPath><clipPath id="s"><path d="${SCREEN}"/></clipPath>
  ${rim}${horn}<g ${MIRROR}>${horn}</g>
  <path d="${PLATE}" transform="translate(8 3.5)" fill="${SKIN_SIDE}" stroke="${INK}" stroke-width="5.4"/>
  <path d="${PLATE}" fill="${SKIN_DARK}"/><g clip-path="url(#p)"><path d="${PLATE}" fill="${SKIN}" transform="translate(-4.5 -6)"/></g>
  <path d="M52.5 72C53.6 57 60 49.5 74 47.8M83 46.7L92 46" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>
  <path d="${PLATE}" fill="none" stroke="${INK}" stroke-width="5.4"/>
  <path d="${SCREEN}" fill="${GLASS_DARK}"/><g clip-path="url(#s)"><path d="${SCREEN}" fill="${GLASS}" transform="translate(3.5 5)"/>
  <path d="M118 44H141L97 128H74ZM148 44H154L110 128H104Z" fill="${GLASS_LIGHT}" opacity=".55"/></g>
  <path d="${SCREEN}" fill="none" stroke="${INK}" stroke-width="4.4"/>${face(GLOW, HOT, '<rect x="119" y="68.5" width="7" height="12.5" rx="3" fill="#fff"/>')}`;

/** Konzentrationslinien: Keile vom Rand zur Mitte. */
const rays = Array.from({ length: 22 }, (_, index) => {
  const angle = (index / 22) * 2 * Math.PI, half = index % 2 ? 0.062 : 0.09, inner = index % 3 ? 27 : 33;
  const at = (a, r) => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
  return `M${at(angle, inner)}L${at(angle - half, 76)}L${at(angle + half, 76)}Z`;
}).join("");

const { x, y, size: box } = HEAD_BOX;
/** Der Kopf sitzt mittig und nimmt `scale` der Breite ein. */
const icon = (scale, radius) => {
  const factor = (100 / box) * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><clipPath id="k"><rect width="100" height="100" rx="${radius}"/></clipPath>
  <g clip-path="url(#k)"><rect width="100" height="100" fill="#ff8a5c"/><path d="${rays}" fill="#ffd9a8"/></g>
  <g transform="translate(50 50) scale(${factor.toFixed(4)}) translate(${-(x + box / 2)} ${-(y + box / 2)})">${head}</g></svg>`;
};

// Android nimmt vom Badge nur die Deckkraft: Gesicht als Loch in der Fläche.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${box} ${box}"><mask id="m" maskUnits="userSpaceOnUse" x="0" y="-40" width="220" height="220"><rect x="0" y="-40" width="220" height="220" fill="#fff"/>${face("#000", "#000")}</mask><g mask="url(#m)" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"><path d="${HORN}"/><path d="${HORN}" ${MIRROR}/><path d="${PLATE}"/></g></svg>`;

const png = (svg, size, name) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(`public/icons/${name}.png`);

writeFileSync("public/icon.svg", icon(0.78, 23));
// Chrome tauscht das Symbol einer abgelegten App nur, wenn sich dessen Adresse ändert. Deshalb hängt das Bild als Fingerabdruck daran.
const print = createHash("sha256").update(icon(0.78, 23)).digest("hex").slice(0, 8), MANIFEST = "public/manifest.webmanifest";
writeFileSync(MANIFEST, readFileSync(MANIFEST, "utf8").replace(/(\/icons\/[\w-]+\.png)(\?v=\w+)?/g, `$1?v=${print}`));
await Promise.all([
  png(icon(0.78, 23), 192, "icon-192"),
  png(icon(0.78, 23), 512, "icon-512"),
  png(icon(0.56, 0), 512, "maskable-512"),
  png(icon(0.72, 0), 180, "apple-180"),
  png(badge, 96, "badge-96"),
]);
