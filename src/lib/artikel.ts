/**
 * Liest, was man auf einen Einkaufszettel schreibt: „Milch, 6 Eier und 500 g
 * Hack“ sind drei Artikel, zwei davon mit Menge.
 */

export type ArticleInput = { name: string; amount: string | null };

export const MAX_ARTICLES = 30;

const UNITS =
  "kg|g|gramm|mg|l|liter|ml|cl|stück|stk|st|packungen|packung|pack|päckchen|pck|pkg|dosen|dose|flaschen|flasche|becher|beutel|tüten|tüte|gläser|glas|kisten|kiste|kästen|kasten|rollen|rolle|bund|netze|netz|tafeln|tafel|scheiben|tuben|tube|köpfe|kopf|zehen|x";
const NUMBER = "\\d+(?:[.,]\\d+)?(?:\\s?[-–]\\s?\\d+)?";
const WORDS = "eine|einen|ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf|halbes|halbe|paar";
const FRONT = new RegExp(`^(${NUMBER}|(?:${WORDS})(?=\\s))\\s*(?:(${UNITS})\\b\\.?)?\\s*(\\p{L}.*)$`, "iu");
const BACK = new RegExp(`^(.+?)[\\s,(]+(${NUMBER})\\s*(?:(${UNITS})\\b\\.?)?\\)?$`, "i");

const DIGITS: Record<string, string> = {
  ein: "1", eine: "1", einen: "1", zwei: "2", drei: "3", vier: "4", fünf: "5", sechs: "6",
  sieben: "7", acht: "8", neun: "9", zehn: "10", zwölf: "12",
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function amountText(count: string, unit: string | undefined): string {
  const number = DIGITS[count.toLowerCase()] ?? count.replace(/\s/g, "");
  if (!unit || unit.toLowerCase() === "x") return number;
  const short = unit.toLowerCase();
  if (short === "liter") return `${number} l`;
  if (short === "gramm") return `${number} g`;
  if (short === "stk" || short === "st") return `${number} Stück`;
  return `${number} ${short.length <= 2 ? short : capital(short)}`;
}

function parseOne(text: string): ArticleInput | null {
  const clean = text.trim().replace(/^[-*•]\s*/, "").replace(/[.!]+$/, "").trim();
  if (!clean) return null;
  const front = clean.match(FRONT);
  if (front) {
    return { name: capital(front[3].trim()), amount: amountText(front[1], front[2]) };
  }
  const back = clean.match(BACK);
  if (back && /\p{L}/u.test(back[1])) {
    return { name: capital(back[1].replace(/[,(\s]+$/, "")), amount: amountText(back[2], back[3]) };
  }
  return { name: capital(clean), amount: null };
}

export function parseArticles(text: string): ArticleInput[] {
  return text
    // Das Komma in „1,5 l“ trennt nichts.
    .split(/\s*(?:[\n;]|,(?!\d)|\s(?:und|sowie|&|\+)\s)\s*/i)
    .flatMap((part) => parseOne(part) ?? [])
    .filter(({ name }) => name.length <= 100)
    .slice(0, MAX_ARTICLES);
}
