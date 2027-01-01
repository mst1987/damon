/**
 * Damons Kopf in Zahlen: Umrisse und Farben, die sich die Figur, das Logo und
 * das App-Symbol (`scripts/symbole.mjs`) teilen. Gezeichnet wie ein Anime-Bild:
 * Tuschekontur, eine Grundfarbe, ein harter Schatten, ein Glanzlicht. Keine
 * Verläufe.
 */
export const INK = "#2a0f33";
export const RED = "#f25538", RED_DARK = "#c13219", RED_LIGHT = "#ffa88f";
export const SKIN = "#ffcfab", SKIN_DARK = "#f0a279", SKIN_SIDE = "#cf7a52", SKIN_LIGHT = "#fff3e6";
export const GLASS = "#38184a", GLASS_DARK = "#220c2e", GLASS_LIGHT = "#55296b";
export const GLOW = "#ffeeda", HOT = "#ff6a45", GOLD = "#ffd24d";

export const PLATE = "M75 40Q105 36.5 135 40C154.5 42 163.5 51 165 70Q166.5 87 165 104C163.5 123 154.5 132 135 134Q105 137.5 75 134C55.5 132 46.5 123 45 104Q43.5 87 45 70C46.5 51 55.5 42 75 40Z";
export const SCREEN = "M77 51Q105 48.5 133 51C148 52.5 154 58.5 155 72Q156 86 155 100C154 113.5 148 119.5 133 121Q105 123.5 77 121C62 119.5 56 113.5 55 100Q54 86 55 72C56 58.5 62 52.5 77 51Z";
/** Das linke Horn: aussen gerade hinauf, bündig mit dem Kopf, innen im Bogen zur Stirn. */
export const HORN = "M44.3 86V22.5C44.3 15 55.2 14 57 21.5C60 33 72 39.5 97 42L80 66Z";
export const HORN_SHADE = "M38 90V12C45 36 57 47 90 50.5L80 90Z";
/** Das rechte Horn ist das Spiegelbild, bündig mit der Seitenwand des Gehäuses (sie steht 8 weiter rechts). */
export const HORN_MIRROR = "translate(218 0) scale(-1 1)";
/** Die Augen im Logo und im App-Symbol: etwas kleiner, um die Mitte des Schirms. */
export const LOGO_EYES = "translate(14 11.2) scale(.87)";
/** Das Quadrat um den Kopf samt Hörnern. */
export const HEAD_BOX = { x: 38, y: 6, size: 142 };
