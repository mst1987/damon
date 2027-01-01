import type { Trick } from "@/components/nummern";

/**
 * Damons Kleiderschrank: was er zu welcher Arbeit und zu welchem Hobby anzieht.
 * Jedes Kostüm ist aus wenigen Teilen zusammengesetzt. Genäht werden sie in
 * `figur3d/kleider.ts`. Ansehen kann man sie beim Entwickeln unter `/werkstatt`;
 * in der App trägt er bisher nur den Kapuzenpulli (siehe `docs/persoenlich.md`).
 */

/** Eine Farbe im Licht und dieselbe im Schatten. */
export type Tint = readonly [base: string, dark: string];

export type Top = "hoodie" | "hemd" | "kittel" | "trikot" | "jacke";
export type Hat =
  | "muetze" | "bommelmuetze" | "kappe" | "helm" | "radhelm" | "kochmuetze" | "doktorhut" | "strohhut" | "wanderhut" | "suedwester"
  | "stirnband" | "barett" | "nikolaus" | "partyhut" | "narrenkappe";
export type Worn =
  | "brille" | "nickelbrille" | "headset" | "schal" | "krawatte" | "ausweis" | "stethoskop" | "schuerze" | "weste" | "rucksack" | "kamera"
  | "werkzeug" | "nummer" | "startnummer" | "gitarre" | "halstuch" | "schweissband" | "blumen" | "farbkleckse";

/** Wo die Hände in Ruhe sind: in der Bauchtasche, in den Seitentaschen, im Kittel, in die Hüften gestemmt. */
export type Hands = "bauch" | "seite" | "kittel" | "huefte";

export type Outfit = {
  title: string;
  top: Top;
  cloth: Tint;
  /** Bündchen, Kragen, Hemd unter dem Kittel. */
  trim: Tint;
  legs: Tint;
  hat?: Hat;
  /** Farbe von Hut, Schal und Schürze. */
  accent: Tint;
  worn?: readonly Worn[];
  hands: Hands;
  /** Was ihm darin im Leerlauf einfällt. */
  tricks: readonly Trick[];
};

const RED: Tint = ["#f25538", "#c13219"], WHITE: Tint = ["#ffffff", "#d3c6e4"], NAVY: Tint = ["#3b4a86", "#232c5c"], PLUM: Tint = ["#5b3164", "#3c1c45"];
const JEANS: Tint = ["#4a6fb5", "#2f4b86"], SAND: Tint = ["#c9a071", "#96714a"], GRAPHITE: Tint = ["#4b4759", "#2f2b3c"], GOLD: Tint = ["#ffcf45", "#dd9a1c"];
const MINT: Tint = ["#57c9ae", "#2f9580"], SKY: Tint = ["#cfe2ff", "#9db9ea"], GRASS: Tint = ["#58a65c", "#367a41"], VIOLET: Tint = ["#7a55d6", "#5232a3"];

export const OUTFITS = {
  standard: { title: "Kapuzenpulli", top: "hoodie", cloth: RED, trim: ["#d94327", "#a82912"], legs: PLUM, accent: RED, hands: "bauch", tricks: [] },
  // Arbeit
  code: { title: "Programmieren", top: "hoodie", cloth: NAVY, trim: ["#2f3b70", "#1b2349"], legs: GRAPHITE, hat: "muetze", accent: GOLD, worn: ["brille"], hands: "bauch", tricks: ["tippt", "kaffee"] },
  buero: { title: "Büro", top: "hemd", cloth: SKY, trim: WHITE, legs: NAVY, accent: RED, worn: ["krawatte", "ausweis"], hands: "huefte", tricks: ["kaffee", "tippt"] },
  klinik: { title: "Klinik und Pflege", top: "kittel", cloth: WHITE, trim: MINT, legs: MINT, accent: RED, worn: ["stethoskop"], hands: "kittel", tricks: ["kaffee"] },
  handwerk: { title: "Handwerk", top: "hemd", cloth: JEANS, trim: JEANS, legs: GRAPHITE, hat: "helm", accent: GOLD, worn: ["weste", "werkzeug"], hands: "huefte", tricks: ["kaffee"] },
  kueche: { title: "Kochen", top: "hemd", cloth: WHITE, trim: WHITE, legs: GRAPHITE, hat: "kochmuetze", accent: WHITE, worn: ["schuerze", "halstuch"], hands: "bauch", tricks: ["pfanne"] },
  lehre: { title: "Lernen und Lehren", top: "hemd", cloth: ["#6d9a78", "#467153"], trim: WHITE, legs: SAND, hat: "doktorhut", accent: NAVY, worn: ["nickelbrille", "krawatte"], hands: "huefte", tricks: ["buch"] },
  laden: { title: "Laden und Service", top: "hemd", cloth: WHITE, trim: WHITE, legs: GRAPHITE, hat: "kappe", accent: GRASS, worn: ["schuerze"], hands: "bauch", tricks: ["kaffee"] },
  fahrer: { title: "Fahren und Liefern", top: "jacke", cloth: ["#ffb02e", "#d67f12"], trim: GRAPHITE, legs: GRAPHITE, hat: "kappe", accent: NAVY, hands: "seite", tricks: ["kaffee"] },
  atelier: { title: "Gestalten", top: "hemd", cloth: SKY, trim: WHITE, legs: JEANS, hat: "barett", accent: RED, worn: ["farbkleckse", "halstuch"], hands: "huefte", tricks: ["foto", "musik"] },
  // Freizeit
  training: { title: "Training", top: "trikot", cloth: ["#39404f", "#232834"], trim: RED, legs: RED, hat: "stirnband", accent: RED, worn: ["schweissband"], hands: "huefte", tricks: ["hantel", "laeuft"] },
  laufen: { title: "Laufen", top: "trikot", cloth: ["#2fb8d9", "#1a86a8"], trim: GOLD, legs: GRAPHITE, hat: "stirnband", accent: GOLD, worn: ["startnummer"], hands: "huefte", tricks: ["laeuft"] },
  fussball: { title: "Fußball", top: "trikot", cloth: WHITE, trim: RED, legs: RED, accent: RED, worn: ["nummer"], hands: "huefte", tricks: ["ball"] },
  rad: { title: "Radfahren", top: "trikot", cloth: GOLD, trim: GRAPHITE, legs: GRAPHITE, hat: "radhelm", accent: ["#ff5a3c", "#c8321b"], hands: "huefte", tricks: ["laeuft", "umsehen"] },
  zocken: { title: "Zocken", top: "hoodie", cloth: VIOLET, trim: ["#5a3bb0", "#3b217f"], legs: GRAPHITE, accent: ["#5cf0c8", "#22ad92"], worn: ["headset"], hands: "bauch", tricks: ["zockt"] },
  musik: { title: "Musik", top: "jacke", cloth: ["#4a4460", "#2b2640"], trim: RED, legs: JEANS, hat: "stirnband", accent: RED, worn: ["gitarre"], hands: "seite", tricks: ["gitarre", "musik"] },
  wandern: { title: "Draußen", top: "jacke", cloth: GRASS, trim: ["#3f7f49", "#285833"], legs: SAND, hat: "wanderhut", accent: SAND, worn: ["rucksack"], hands: "seite", tricks: ["foto", "umsehen"] },
  lesen: { title: "Lesen", top: "hoodie", cloth: ["#a33b57", "#74233c"], trim: ["#862c46", "#5a182d"], legs: SAND, accent: GOLD, worn: ["nickelbrille", "schal"], hands: "bauch", tricks: ["buch"] },
  foto: { title: "Fotografieren", top: "jacke", cloth: SAND, trim: ["#a17a4e", "#765433"], legs: JEANS, hat: "barett", accent: NAVY, worn: ["kamera"], hands: "seite", tricks: ["foto"] },
  garten: { title: "Garten", top: "hemd", cloth: RED, trim: RED, legs: JEANS, hat: "strohhut", accent: GRASS, worn: ["schuerze"], hands: "bauch", tricks: ["giesst"] },
  reisen: { title: "Reisen und Meer", top: "hemd", cloth: ["#2fb8d9", "#1a86a8"], trim: ["#2fb8d9", "#1a86a8"], legs: SAND, hat: "strohhut", accent: RED, worn: ["blumen", "kamera"], hands: "huefte", tricks: ["foto"] },
  // Wetter und besondere Tage
  regen: { title: "Regen", top: "jacke", cloth: ["#ffd23d", "#dd9f14"], trim: ["#f0b92a", "#c0850c"], legs: NAVY, hat: "suedwester", accent: ["#ffd23d", "#dd9f14"], hands: "seite", tricks: ["umsehen"] },
  winter: { title: "Kälte und Schnee", top: "jacke", cloth: ["#4f8fe0", "#2f62ab"], trim: WHITE, legs: NAVY, hat: "bommelmuetze", accent: RED, worn: ["schal"], hands: "seite", tricks: ["niesen"] },
  karneval: { title: "Karneval", top: "hoodie", cloth: WHITE, trim: RED, legs: RED, hat: "narrenkappe", accent: RED, hands: "bauch", tricks: ["tanzen"] },
  weihnachten: { title: "Weihnachten", top: "hoodie", cloth: ["#3f8f58", "#256440"], trim: WHITE, legs: PLUM, hat: "nikolaus", accent: RED, worn: ["schal"], hands: "bauch", tricks: ["winken"] },
  party: { title: "Feiern", top: "hoodie", cloth: RED, trim: ["#d94327", "#a82912"], legs: PLUM, hat: "partyhut", accent: ["#5b9bf0", "#3a74c4"], hands: "bauch", tricks: ["tanzen", "salto"] },
} as const satisfies Record<string, Outfit>;

export type OutfitName = keyof typeof OUTFITS;
export const isOutfit = (value: unknown): value is OutfitName => typeof value === "string" && Object.hasOwn(OUTFITS, value);
export const outfitOf = (name: OutfitName): Outfit => OUTFITS[name];
