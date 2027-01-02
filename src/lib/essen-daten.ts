import type { ArticleInput } from "@/lib/artikel";
import type { Change, Planned, Said } from "@/lib/essen";
import type { Avoided } from "@/lib/essen-geschmack";
import { reheats, type Dish, type Ingredient } from "@/lib/gerichte";
import { isDay } from "@/lib/zeit";

/**
 * Was zum Essen von aussen kommt, geprüft: aus dem Haushalt (`GET essen`,
 * `GET gerichte`, `GET abneigungen`) und aus dem Browser (`MealStep`, dazu der
 * Weg zurück). Unlesbares fällt weg, statt den ganzen Plan zu verhindern.
 */

const MAX_TITLE = 160, MAX_NAME = 100, MAX_AMOUNT = 40, MAX_NOTE = 200;
/** So lang darf ein Gericht heissen, das jemand hier einträgt. Mehr passt auf keine Karte und nicht ins Rezeptbuch. */
export const MAX_DISH = 120;
const record = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const word = (value: unknown, max: number): string | null => (typeof value === "string" && value.trim() !== "" && value.length <= max ? value.trim() : null);
const between = (value: unknown, low: number, high: number): number | null => (typeof value === "number" && value >= low && value <= high ? value : null);
const aDay = (value: unknown): value is string => typeof value === "string" && isDay(value);

// --- Aus dem Haushalt --------------------------------------------------------

/** Ein Tag aus `GET essen` oder aus der Antwort auf `PUT essen`. Ohne Titel ist er frei. */
export type HouseholdDay = { day: string; meal: Planned | null };
export function parseHouseholdDay(value: unknown): HouseholdDay | null {
  const { tag, titel, gericht, reste, doppelt, hinweis, stand } = record(value), title = word(titel, MAX_TITLE);
  if (!aDay(tag)) return null;
  if (!title) return { day: tag, meal: null };
  return { day: tag, meal: { day: tag, title, dish: word(gericht, MAX_NAME), leftover: reste === true, double: doppelt === true && reste !== true, note: word(hinweis, 400), version: word(stand, MAX_NAME), from: "haushalt" } };
}
export const parseHouseholdDays = (value: unknown): HouseholdDay[] => list(record(value).tage).flatMap((entry) => parseHouseholdDay(entry) ?? []);
export function parsePlan(value: unknown): { people: number; meals: Planned[] } | null {
  const { tage, personen } = record(value);
  return Array.isArray(tage) ? { people: Math.round(between(personen, 1, 40) ?? 2), meals: parseHouseholdDays(value).flatMap(({ meal }) => meal ?? []) } : null;
}

const toIngredient = (value: unknown): Ingredient[] => {
  const { name, menge, vorrat } = record(value), what = word(name, MAX_NAME);
  return what ? [{ name: what, amount: word(menge, MAX_AMOUNT), pantry: vorrat === true, optional: false }] : [];
};
export function parseDish(value: unknown): Dish | null {
  const { id, titel, minuten, portionen, zutaten, schritte, bild } = record(value), title = word(titel, MAX_TITLE), key = word(id, MAX_NAME), minutes = between(minuten, 1, 1440), portions = between(portionen, 1, 40);
  if (!title || !key) return null;
  return { id: key, title, minutes: minutes && Math.round(minutes), portions, suits: null, keeps: reheats(title), ingredients: list(zutaten).slice(0, 60).flatMap(toIngredient), steps: list(schritte).slice(0, 40).flatMap((step) => word(step, 1000) ?? []), own: true, photo: bild === true };
}
export function parseDishes(value: unknown): Dish[] | null {
  const { gerichte } = record(value);
  return Array.isArray(gerichte) ? gerichte.flatMap((entry) => parseDish(entry) ?? []) : null;
}
export function parseAvoided(value: unknown): Avoided[] | null {
  const { abneigungen } = record(value);
  if (!Array.isArray(abneigungen)) return null;
  // Fehlt „weglassbar“, gilt das Strengere: Lieber ein Vorschlag weniger als einer, den jemand nicht verträgt.
  return abneigungen.flatMap((entry): Avoided[] => { const { name, weglassbar } = record(entry), what = word(name, MAX_NAME); return what ? [{ name: what, strict: weglassbar !== true }] : []; });
}

// --- An den Haushalt ---------------------------------------------------------

export const toHouseholdDay = ({ day, title, dish, leftover, double, note, before }: Change) => ({ tag: day, titel: title && title.slice(0, MAX_TITLE), gericht: title ? dish : null, reste: title !== null && leftover, doppelt: title !== null && double, hinweis: title ? (note && note.slice(0, MAX_NOTE)) : null, stand: before });
export const toRecipe = ({ title, minutes, portions, ingredients, steps }: Dish) => ({
  titel: title.slice(0, MAX_DISH), minuten: minutes, portionen: portions, zutaten: ingredients.slice(0, 40).map(({ name, amount }) => ({ name: name.slice(0, MAX_NAME), menge: amount && amount.slice(0, MAX_AMOUNT) })), schritte: steps.slice(0, 20).map((step) => step.slice(0, 800)),
});

// --- Aus dem Browser ---------------------------------------------------------

/**
 * Was auf dem Tag stand, als jemand ihn antippte: der Name oder `null` für
 * frei. Steht dort inzwischen etwas anderes, überschreibt Damon es nicht.
 */
export type Seen = Record<string, string | null>;
/** Alles, was man mit dem Essen tun kann. */
export type MealStep =
  | { kind: "set"; day: string; title: string; note: string | null; double: boolean; seen?: Seen }
  | { kind: "week"; meals: { day: string; title: string; note: string | null }[]; seen?: Seen }
  | { kind: "leftover" | "clear"; day: string; seen?: Seen }
  | { kind: "swap"; from: string; to: string; seen?: Seen }
  /** Diese Vorschläge nicht, jedenfalls nicht für diesen Tag. */
  | { kind: "no"; day: string; titles: string[] }
  /** „Heute nicht“, und: Er hat gefragt. */
  | { kind: "later" | "asked" }
  | { kind: "avoid"; names: string[]; strict: boolean }
  | { kind: "allow"; names: string[] }
  /** Woran lag es? Erst das Gericht, dann eine Zutat daraus. */
  | { kind: "why" | "which"; title: string }
  | { kind: "stock"; names: string[]; how: "abgehakt" | "alle" | null }
  | { kind: "list"; items: ArticleInput[] }
  | { kind: "ingredient"; title: string; name: string; amount: string | null; add: boolean }
  | { kind: "say"; text: string };

const areNames = (value: unknown, max = MAX_NAME, most = 40): string[] | null => { const all = list(value), names = all.flatMap((one) => word(one, max) ?? []); return all.length > 0 && all.length <= most && names.length === all.length ? names : null; };
function seenOf(value: unknown): { seen?: Seen } {
  const all = Object.entries(record(value)).filter((entry): entry is [string, string | null] => isDay(entry[0]) && (entry[1] === null || typeof entry[1] === "string")).slice(0, 14);
  return all.length > 0 ? { seen: Object.fromEntries(all) } : {};
}
const noteOf = (value: unknown) => word(value, MAX_NOTE);
function articlesOf(value: unknown): ArticleInput[] | null {
  const all = list(value), items = all.flatMap((one): ArticleInput[] => { const { name, amount } = record(one), what = word(name, MAX_NAME); return what ? [{ name: what, amount: word(amount, MAX_AMOUNT) }] : []; });
  return items.length > 0 && items.length === all.length && items.length <= 60 ? items : null;
}

export function parseMealStep(value: unknown): MealStep | null {
  const step = record(value), { kind, day, from, to } = step, title = word(step.title, MAX_DISH), name = word(step.name, MAX_NAME), seen = seenOf(step.seen);
  switch (kind) {
    case "set": return aDay(day) && title ? { kind, day, title, note: noteOf(step.note), double: step.double === true, ...seen } : null;
    case "week": {
      const meals = list(step.meals).flatMap((one) => { const { day: at, title: what, note } = record(one), text = word(what, MAX_DISH); return aDay(at) && text ? [{ day: at, title: text, note: noteOf(note) }] : []; });
      return meals.length > 0 && meals.length <= 7 && new Set(meals.map((one) => one.day)).size === meals.length ? { kind, meals, ...seen } : null;
    }
    case "leftover":
    case "clear": return aDay(day) ? { kind, day, ...seen } : null;
    case "swap": return aDay(from) && aDay(to) && from !== to ? { kind, from, to, ...seen } : null;
    case "no": { const titles = areNames(step.titles, MAX_TITLE, 7); return aDay(day) && titles ? { kind, day, titles } : null; }
    case "later":
    case "asked": return { kind };
    case "avoid": { const names = areNames(step.names, 60, 10); return names ? { kind, names, strict: step.strict === true } : null; }
    case "allow": { const names = areNames(step.names, MAX_NAME, 10); return names ? { kind, names } : null; }
    case "why":
    case "which": return title ? { kind, title } : null;
    case "stock": { const names = areNames(step.names), { how } = step; return names && (how === null || how === "abgehakt" || how === "alle") ? { kind, names, how } : null; }
    case "list": { const items = articlesOf(step.items); return items ? { kind, items } : null; }
    case "ingredient": return title && name ? { kind, title, name, amount: word(step.amount, MAX_AMOUNT), add: step.add === true } : null;
    case "say": { const text = word(step.text, 400); return text ? { kind, text } : null; }
    default: return null;
  }
}

// --- Der Weg zurück ----------------------------------------------------------

export type MealUndo = {
  was: "essen";
  /** Diese Tage wieder so, wie sie waren. */
  plan?: Change[];
  learn?: Avoided[]; forget?: string[];
  /** Ablehnungen, die nicht mehr gelten. */
  free?: string[];
  /** Was Damon vorher über den Schrank wusste. Ohne `how` wusste er nichts. */
  stock?: { name: string; day: string; how: Said["how"] | null }[];
  ingredient?: { title: string; name: string; amount: string | null; add: boolean };
};
const textOrNull = (value: unknown, max: number): boolean => value === null || (typeof value === "string" && value.length <= max);
const isChange = (value: unknown): value is Change => {
  const { day, title, dish, leftover, double, note, before } = record(value);
  return aDay(day) && textOrNull(title, MAX_TITLE) && textOrNull(dish, MAX_NAME) && typeof leftover === "boolean" && typeof double === "boolean" && textOrNull(note, 400) && textOrNull(before, MAX_NAME);
};
const all = <T>(value: unknown, check: (one: unknown) => one is T, most: number): T[] | null => (Array.isArray(value) && value.length > 0 && value.length <= most && value.every(check) ? value : null);
const isShort = (one: unknown): one is string => typeof one === "string" && one !== "" && one.length <= 300;
const isAvoided = (one: unknown): one is Avoided => isShort(record(one).name) && typeof record(one).strict === "boolean";
const isStock = (one: unknown): one is NonNullable<MealUndo["stock"]>[number] => { const { name, day, how } = record(one); return isShort(name) && aDay(day) && [null, "abgehakt", "gekauft", "alle"].includes(how as string | null); };

/** Kommt aus dem Browser oder aus dem gespeicherten Gespräch zurück. Was nicht stimmt, macht den ganzen Schritt ungültig. */
export function parseMealUndo(value: unknown): MealUndo | null {
  const { plan, learn, forget, free, stock, ingredient } = record(value), undo: MealUndo = { was: "essen" };
  const parts = { plan: all(plan, isChange, 14), learn: all(learn, isAvoided, 20), forget: all(forget, isShort, 20), free: all(free, isShort, 20), stock: all(stock, isStock, 40) };
  for (const [key, given] of Object.entries({ plan, learn, forget, free, stock })) if (given !== undefined && !parts[key as keyof typeof parts]) return null;
  Object.assign(undo, Object.fromEntries(Object.entries(parts).filter(([, part]) => part)));
  if (ingredient !== undefined) {
    const { title, name, amount, add } = record(ingredient), dish = word(title, MAX_TITLE), what = word(name, MAX_NAME);
    if (!dish || !what || !textOrNull(amount, MAX_AMOUNT) || typeof add !== "boolean") return null;
    undo.ingredient = { title: dish, name: what, amount: amount as string | null, add };
  }
  return Object.keys(undo).length > 1 ? undo : null;
}

// --- Fotos -------------------------------------------------------------------

/** Grösser ist kein Rezeptfoto. */
export const MAX_PHOTO = 8 * 1024 * 1024;
/** Nur Bilder, in denen nichts laufen kann. Ein SVG darf Skripte tragen und käme hier unter Damons eigener Adresse an; dann bleibt es beim gezeichneten Gericht. */
const PHOTOS: readonly [type: string, test: (bytes: Uint8Array) => boolean][] = [
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/png", (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ["image/webp", (b) => text4(b, 0) === "RIFF" && text4(b, 8) === "WEBP"],
  ["image/avif", (b) => text4(b, 4) === "ftyp" && /^avi[fs]$/.test(text4(b, 8))],
];
const text4 = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
/** Welche Bildart es wirklich ist. Was die Gegenstelle behauptet, zählt nicht, nur die ersten Bytes. `null`: nicht weiterreichen. */
export const photoType = (bytes: Uint8Array): string | null => (bytes.length > 12 && bytes.length <= MAX_PHOTO ? (PHOTOS.find(([, test]) => test(bytes))?.[0] ?? null) : null);
export const PHOTO_HEADERS = { "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": "inline" } as const;
