// Zeichnet die App-Symbole neu:  node scripts/symbole.mjs
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const head = (dark, light, horn, cursor) => `
  <path d="M14 40C8 28 9 14 16 6C19 18 26 24 38 26Z" fill="${horn}"/>
  <path d="M86 40C92 28 91 14 84 6C81 18 74 24 62 26Z" fill="${horn}"/>
  <rect x="10" y="24" width="80" height="68" rx="20" fill="${dark}"/>
  <path d="M29 46L42 58L29 70" fill="none" stroke="${light}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="54" y="42" width="17" height="33" rx="4" fill="${cursor}"/>`;

const icon = (scale, radius) => {
  const shift = 50 - 50 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="${radius}" fill="#ffc9a3"/><g transform="translate(${shift} ${shift}) scale(${scale})">${head("#3a1d3f", "#ffffff", "#b52c14", "#f0573a")}</g></svg>`;
};
// Android nimmt vom Badge nur die Deckkraft: Gesicht als Loch in der Fläche.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><mask id="m"><rect width="100" height="100" fill="#fff"/><path d="M29 46L42 58L29 70" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><rect x="54" y="42" width="18" height="33" rx="4" fill="#000"/></mask><g mask="url(#m)" fill="#fff"><path d="M14 40C8 28 9 14 16 6C19 18 26 24 38 26Z"/><path d="M86 40C92 28 91 14 84 6C81 18 74 24 62 26Z"/><rect x="10" y="24" width="80" height="68" rx="20"/></g></svg>`;

const png = (svg, size, name) =>
  sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(`public/icons/${name}.png`);

writeFileSync("public/icon.svg", icon(0.74, 23));
await Promise.all([
  png(icon(0.74, 23), 192, "icon-192"),
  png(icon(0.74, 23), 512, "icon-512"),
  png(icon(0.58, 0), 512, "maskable-512"),
  png(icon(0.7, 0), 180, "apple-180"),
  png(badge, 96, "badge-96"),
]);
