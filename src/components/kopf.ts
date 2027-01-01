/**
 * Die Köpfe in Zahlen: Umrisse und Farben, die sich Figur, Logo und App-Symbol
 * (`scripts/symbole.mjs`) teilen. Gezeichnet wie ein Anime-Bild: Tuschekontur,
 * eine Grundfarbe, ein harter Schatten, ein Glanzlicht. Keine Verläufe.
 *
 * Es gibt zwei Figuren: Damon, den Terminalkopf mit Hörnern, und die Ameise mit
 * dem Zauberstab. Sie ist ein Tier und hat mit Technik nichts zu tun.
 */
export type FigureName = "damon" | "ameise";

export const INK = "#2a0f33";
export const RED = "#f25538", RED_DARK = "#c13219", RED_LIGHT = "#ffa88f";
export const SKIN = "#ffcfab", SKIN_DARK = "#f0a279", SKIN_SIDE = "#cf7a52", SKIN_LIGHT = "#fff3e6";
export const GLASS = "#38184a", GLASS_DARK = "#220c2e", GLASS_LIGHT = "#55296b";
export const GLOW = "#ffeeda", HOT = "#ff6a45", GOLD = "#ffd24d";

export const PLATE = "M75 40Q105 36.5 135 40C154.5 42 163.5 51 165 70Q166.5 87 165 104C163.5 123 154.5 132 135 134Q105 137.5 75 134C55.5 132 46.5 123 45 104Q43.5 87 45 70C46.5 51 55.5 42 75 40Z";
export const SCREEN = "M77 51Q105 48.5 133 51C148 52.5 154 58.5 155 72Q156 86 155 100C154 113.5 148 119.5 133 121Q105 123.5 77 121C62 119.5 56 113.5 55 100Q54 86 55 72C56 58.5 62 52.5 77 51Z";
/** Damons linkes Horn, kurz und glatt; das rechte ist sein Spiegelbild an x = 107. */
export const HORN = "M62 54C46 46 39 30 44 13C45.2 9 50.4 8.4 52.6 12C59 23 68 32 86 39L78 56Z";
export const HORN_SHADE = "M60 58C42 49 34 31 39 11C44 29 54 40 78 47L78 62Z";
/** Das Quadrat um den Kopf samt Hörnern. */
export const HEAD_BOX = { x: 37, y: 3, size: 142 };

/** Die Ameise: Kopf und Brust rotbraun, der Hinterleib dunkel, wie bei der Waldameise. */
export const ANT = {
  base: "#d06d42", dark: "#a54c2d", back: "#8f402c", backDark: "#642a21", backLight: "#c96d52", leg: "#80382a", legDark: "#5b251b",
  blush: "#ff948a", eye: "#8a4a86",
  head: "M100 24C130 24 155 40 160 70C166 104 140 128 100 128S34 104 40 70C45 40 70 24 100 24Z",
  shine: "M48 73C50 58 56.5 47.5 65.5 41.5",
  /** Der linke Fühler: gerader Schaft, scharfer Knick, Geissel, Keule. Spiegelbild an x = 100. */
  shaft: "M83 39C81 23 75 9 67 -2", whip: "M67 -2C57 -7 46 -5 37 4", club: "M46 -2L35 7",
  box: { x: 22, y: -22, size: 156 },
};
