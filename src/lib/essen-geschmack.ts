import { isDispensable, sameKey, type Dish } from "@/lib/gerichte";
import { enumerate } from "@/lib/zeit";

/**
 * Was der Haushalt nicht isst. Die Liste lernt Damon nach und nach: aus einem
 * abgelehnten Vorschlag, aus einem Satz („Wir essen keine Pilze“) oder weil es
 * jemand einträgt. Ein Eintrag ist ein Gericht oder eine Zutat. Gründe fragt er
 * nicht ab und merkt sich keine, nur ob etwas auch in einer Fassung „ohne“
 * nicht infrage kommt (`strict`: „vertragen wir nicht“).
 */

export type Avoided = { name: string; strict: boolean };
export const MAX_AVOIDED = 100;

/** Womit „Pilze“ auch gemeint sind. Links das Gesagte, rechts die Zutaten, die darunter fallen. */
const MEAT = "fleisch|hack|hähnchen|hühn|huhn|\\bpute|schinken|speck|bacon|salami|wurst|würst|wiener|frikadelle|bulette|schnitzel|gulasch|\\brind|schwein|\\blamm|steak|(?<!ge)braten\\b|kotelett|roulade|maultasche|bolognese|con carne|döner|kassler|\\bmett\\b";
const CHEESE = "käse|feta|mozzarella|parmesan|gouda|emmentaler|camembert|halloumi";
const GROUPS: readonly [RegExp, RegExp][] = (
  [
    ["pilz", "pilz|champignon|pfifferling|seitling|shiitake"], ["fisch", "fisch|lachs|forelle|kabeljau|scholle|hering|matjes|dorade|zander|sardelle|sardine"],
    ["meeresfr[uü]cht", "garnele|shrimp|krabbe|muschel|tintenfisch|calamari|scampi|meeresfr"], ["fleisch", MEAT],
    ["schwein", "schwein|schinken|speck|bacon|salami|hack|wurst|würst|wiener|maultasche|\\bmett\\b|kassler|frikadelle"], ["rind", "\\brind|hack|gulasch|steak|roulade|bolognese|con carne|frikadelle"], ["gefl[uü]gel", "geflügel|hähnchen|hühn|huhn|\\bpute|\\bente\\b"],
    ["n[uü]ss", "(?<!muskat|kokos)nuss|(?<!muskat|kokos)nüsse|mandel|cashew|pistazie|pesto|nougat"], ["k[aä]s", CHEESE], ["milchprodukt|laktose", `(?<!kokos|hafer|mandel|soja)milch|sahne|schmand|quark|joghurt|butter|${CHEESE}`],
    ["h[uü]lsenfr", "linse|bohne|erbse|soja"], ["gluten|weizen", "nudel|spaghetti|spätzle|mehl|brot|wrap|gnocchi|tortellini|lasagne|couscous|pizza|flammkuchen|maultasche|semmelbrösel|fischstäbchen|pfannkuchen|kaiserschmarrn|sojasoße"],
    ["scharf", "chili|peperoni|scharf"], ["eier?$", "\\bei\\b|\\beier\\b|spiegelei|omelett"],
  ] as const
).map(([said, means]) => [new RegExp(`^(?:${said})`), new RegExp(means)]);
/** „Milch“ meint nicht Kokosmilch, „Nuss“ nicht Muskatnuss. */
const NOT_MEANT: Record<string, RegExp> = { milch: /(?:kokos|hafer|mandel|soja)milch/, butter: /(?:erdnuss|mandel)butter/, nuss: /(?:muskat|kokos)nuss/, käs: /käsekuchen/ };

const plain = (text: string) => sameKey(text).replace(/ß/g, "ss").replace(/[^\p{L}\d]+/gu, " ").trim();
/** Ohne Endung: „Tomaten“ und „Tomate“ sind dasselbe. Ganz kurze Wörter behalten ihre, sonst wäre „Eis“ ein „Ei“. */
const stem = (word: string) => (word === "eier" ? "ei" : word === "nüsse" ? "nuss" : word.replace(/(?<=\p{L}{3})(?:en|e|n|s)$/u, ""));
const words = (text: string) => plain(text).split(" ").filter(Boolean);

/** Steckt `said` in `text`? Am Anfang oder Ende eines Worts zählt es („Pilzsuppe“, „Steinpilze“), mittendrin nicht. */
function names(said: string, text: string): boolean {
  const wanted = words(said).map(stem), given = words(text).map(stem);
  return wanted.length > 0 && wanted.every((one) => given.some((other) => other === one || (one.length >= 4 && !NOT_MEANT[one]?.test(other) && (other.startsWith(one) || other.endsWith(one)))));
}
function touches(said: string, text: string): boolean {
  if (names(said, text)) return true;
  const key = plain(said), group = key.includes(" ") ? undefined : GROUPS.find(([of]) => of.test(key));
  return group !== undefined && group[1].test(text.toLowerCase());
}

export type Fit = {
  /** Kommt es infrage, und wenn nein, woran liegt es? */
  because: Avoided | null;
  /** Diese Zutaten bleiben weg: „ohne Pilze“. */
  without: string[];
};
export function fits({ title, ingredients, own, steps = [] }: Pick<Dish, "title" | "ingredients" | "own"> & Partial<Pick<Dish, "steps">>, avoid: readonly Avoided[]): Fit {
  const without: string[] = [];
  for (const one of avoid) {
    if (touches(one.name, title)) return { because: one, without: [] };
    // Was jemand nicht verträgt, steht über allem: Auch ein Wort in den Schritten zählt, und wovon niemand weiss, was drin ist, kommt nicht infrage.
    if (one.strict && (ingredients.length === 0 || steps.some((step) => touches(one.name, step)))) return { because: one, without: [] };
    for (const { name, optional } of ingredients) {
      if (!touches(one.name, name)) continue;
      if (one.strict || !(optional || (own && isDispensable(name)))) return { because: one, without: [] };
      if (!without.includes(name)) without.push(name);
    }
  }
  return { because: null, without };
}
/** „ohne Champignons“, für die Karte und den Plan. */
export const withoutText = (names: readonly string[]): string | null => (names.length > 0 ? `ohne ${enumerate(names)}` : null);
/** Was laut Hinweis im Plan weggelassen wird. */
export const isLeftOut = (note: string | null, name: string): boolean => note !== null && /^ohne /i.test(note) && note.slice(5).split(/, | und /).some((one) => plain(one) === plain(name));

const same = (a: string, b: string) => words(a).map(stem).join(" ") === words(b).map(stem).join(" ");
/** Nimmt auf, ohne zu verdoppeln. Wer „vertragen“ sagt, verschärft einen Eintrag, abgeschwächt wird er nur von Hand. */
export function learn(avoid: readonly Avoided[], name: string, strict: boolean): Avoided[] {
  const clean = tidy(name), known = avoid.find((one) => same(one.name, clean));
  if (!clean) return [...avoid];
  return known ? avoid.map((one) => (one === known ? { ...one, strict: one.strict || strict } : one)) : [...avoid, { name: clean, strict }];
}
export const unlearn = (avoid: readonly Avoided[], name: string): Avoided[] => avoid.filter((one) => !same(one.name, name));
export const avoidedAs = (avoid: readonly Avoided[], name: string): Avoided | null => avoid.find((one) => same(one.name, name)) ?? null;
const tidy = (name: string) => { const text = name.replace(/["„“.!?]/g, "").replace(/\s+/g, " ").trim().slice(0, 60); return text.charAt(0).toUpperCase() + text.slice(1); };

/** Ein Satz, damit man sieht, was hängen geblieben ist. */
export function learnedText(names: readonly string[], strict: boolean): string {
  const all = enumerate(names.map(tidy));
  return strict ? `Gemerkt: ${all} kommt bei euch nicht auf den Tisch, auch nicht in kleinen Mengen. Was in Fertigem steckt, sehe ich nicht.` : `Gemerkt: ${all} schlage ich nicht mehr vor.`;
}
export const unlearnedText = (name: string) => `Gut, ${tidy(name)} darf wieder dabei sein.`;
