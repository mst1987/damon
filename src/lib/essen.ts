import type { Purchase } from "@/lib/alltag";
import type { ArticleInput } from "@/lib/artikel";
import { fits, isLeftOut, withoutText, type Avoided } from "@/lib/essen-geschmack";
import { addAmounts, BASICS, keepsFor, kindOf, placeFor, reheats, sameKey, scaleAmount, type Dish, type Ingredient, type Place } from "@/lib/gerichte";
import { holiday, isDayOff, shopsOpen } from "@/lib/kalender";
import { addDays, daysAgo, enumerate, formatDay, relativeDay, weekday, type Now } from "@/lib/zeit";

/**
 * Der Essensplan: ein Gericht am Tag, für die nächsten sieben Tage. Was ist
 * noch frei, was passt dorthin, und was fehlt dafür? Feste Regeln, kein
 * Sprachmodell. Alles hier ist rein und läuft im Browser wie auf dem Server:
 * So ist ein Gericht sofort umgehängt, und der Server kommt zum selben Schluss.
 */

export const PLAN_DAYS = 7;
export const MAX_MEAL_IDEAS = 3;
/** So lange kommt dasselbe Gericht nicht wieder. */
export const REST_DAYS = 10;
/** So weit schaut Damon zurück, um zu sehen, was es oft gibt. */
export const LOOK_BACK = 90;
/** Ab dann ist es für heute zu spät zum Planen. */
const TOO_LATE = "18:30";
/** Danach kommt man heute nicht mehr gut zum Einkaufen. */
const LAST_SHOPPING = "20:00";
/** Unter der Woche: Bis hier ist es ein Grund dafür, ab `SLOW` einer dagegen, und über `LONG` kommt es gar nicht infrage. */
const QUICK = 30, SLOW = 45, LONG = 60;
const COLD = 8, HOT = 26;

// --- Der Plan ----------------------------------------------------------------

export type Planned = {
  day: string;
  /** Bei Resten: wovon. */
  title: string;
  /** Kennung im Rezeptbuch des Haushalts, falls es dort eines ist. */
  dish: string | null;
  /** Reste vom Tag davor. Dafür braucht es keine Zutaten. */
  leftover: boolean;
  /** Für zwei Tage gekocht: Die Mengen stehen dann doppelt da. */
  double: boolean;
  /** „ohne Pilze“, oder was im Haushalt von Hand dazugeschrieben wurde. */
  note: string | null;
  /** Der Stand dieses Eintrags im Haushalt. Ändern darf nur, wer den letzten kennt. */
  version: string | null;
  from: "haushalt" | "damon";
};
/** Wie das Wetter an dem Tag wird, mehr braucht das Essen nicht. */
export type Sky = { day: string; high: number; wet: "schnee" | "nass" | null };

/** Alles, was man zum Planen wissen muss. Die Wohnung holt es, wenn der Plan aufgeht. */
export type MealBook = {
  now: Now;
  /** „haushalt“: Plan, Rezepte und Abneigungen liegen dort. „damon“: Die Gegenstelle kennt das noch nicht, er hält sie selbst vor. */
  keeper: "haushalt" | "damon";
  /** Der Haushalt antwortet gerade nicht: Dann ist das hier der letzte bekannte Stand, und ändern geht nicht. */
  stuck: boolean;
  people: number;
  plan: readonly Planned[]; past: readonly Planned[];
  /** Das Rezeptbuch des Haushalts und selbst Angelegtes. */
  dishes: readonly Dish[];
  avoid: readonly Avoided[];
  shopping: readonly { name: string }[]; cart: readonly { name: string }[];
  /** Ob es eine Einkaufsliste gibt, auf die man etwas setzen kann. */
  canShop: boolean;
  bought: readonly Purchase[]; said: readonly Said[];
  dismissed: readonly string[];
  sky: readonly Sky[];
};

export type PlanDay = { day: string; meal: Planned | null; holiday: string | null; shops: boolean };
export const mealAt = (plan: readonly Planned[], day: string): Planned | null => plan.find((meal) => meal.day === day) ?? null;
/** Die nächsten Tage, heute zuerst. */
export const planWeek = (plan: readonly Planned[], today: string, count = PLAN_DAYS): PlanDay[] =>
  Array.from({ length: count }, (_, index) => { const day = addDays(today, index); return { day, meal: mealAt(plan, day), holiday: holiday(day), shops: shopsOpen(day) }; });
/** Die freien Tage, der nächste zuerst. Heute zählt nur, solange noch Zeit zum Kochen ist. */
export const freeDays = (plan: readonly Planned[], now: Now): string[] =>
  planWeek(plan, now.day).filter(({ day, meal }) => !meal && (day > now.day || now.time < TOO_LATE)).map(({ day }) => day);
/** Der letzte Tag bis `day`, an dem man dafür noch einkaufen kann. `null`, wenn es vorher nicht mehr geht. */
export function lastShopDay(day: string, now: Now): string | null {
  for (let one = day; one >= now.day; one = addDays(one, -1)) if (shopsOpen(one) && (one > now.day || now.time < LAST_SHOPPING)) return one;
  return null;
}

/** „Reste: Lasagne“ und „Reste von gestern“: So schreibt es der Wochenplaner des Haushalts. */
export function readTitle(text: string): { title: string; leftover: boolean } {
  const [, rest] = /^\s*reste\b\s*(.*)$/i.exec(text) ?? [];
  if (rest === undefined) return { title: text.trim(), leftover: false };
  const from = rest.replace(/^(?::|vom?n?\b|aus\b)\s*/i, "").trim();
  return { title: !from || /^(gestern|vortag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)$/i.test(from) ? "Reste" : from, leftover: true };
}
/** Steht auf dem Plan, ist aber nichts zum Kochen. */
const AWAY = /essen gehen|bestell|liefer|auswärts|restaurant|eingeladen|kantine|unterwegs/i;
export const isAway = (title: string) => AWAY.test(title);

const blank = (day: string, title: string): Planned => ({ day, title, dish: null, leftover: false, double: false, note: null, version: null, from: "damon" });
const sorted = (plan: readonly Planned[]) => [...plan].sort((a, b) => a.day.localeCompare(b.day));
const isPair = (plan: readonly Planned[], day: string): boolean => { const meal = mealAt(plan, day), next = mealAt(plan, addDays(day, 1)); return meal !== null && !meal.leftover && next !== null && next.leftover && sameKey(next.title) === sameKey(meal.title); };
/** Reste, zu denen am Tag davor nichts gekocht wird. */
const isStray = (plan: readonly Planned[], { day, title, leftover }: Planned) => { const before = mealAt(plan, addDays(day, -1)); return leftover && title !== "Reste" && !(before !== null && sameKey(before.title) === sameKey(title)); };
/**
 * Nach einer Änderung: Reste ohne den Tag davor sind keine mehr und werden gestrichen, und wer keine Reste mehr übrig lässt, kocht
 * nicht doppelt. Was schon vorher so dastand, hat jemand im Haushalt so gewollt und bleibt, wie es ist.
 */
function mend(plan: readonly Planned[], before: readonly Planned[], today: string): Planned[] {
  const was = (meal: Planned) => before.find((one) => one.day === meal.day && one.title === meal.title && one.leftover === meal.leftover && one.double === meal.double);
  const kept = plan.filter((meal) => { const old = was(meal); return meal.day <= today || !isStray(plan, meal) || (old !== undefined && isStray(before, old)); });
  return sorted(kept.map((meal) => { const old = was(meal); return meal.double && meal.day >= today && !isPair(kept, meal.day) && !(old && !isPair(before, old.day)) ? { ...meal, double: false } : meal; }));
}

export type Entry = { title: string; dish?: string | null; note?: string | null; double?: boolean };
/** Trägt ein Gericht ein. Für zwei Tage gekocht, ist der nächste gleich mit belegt. */
export function setMeal(plan: readonly Planned[], day: string, { title, dish = null, note = null, double = false }: Entry, today: string): Planned[] {
  const next = addDays(day, 1), gone = new Set([day, ...(isPair(plan, day) || double ? [next] : [])]), put = { ...blank(day, title), dish, note, double };
  return mend([...plan.filter((meal) => !gone.has(meal.day)), put, ...(double ? [{ ...blank(next, title), dish, leftover: true }] : [])], plan, today);
}
/** Nimmt einen Tag aus dem Plan. Gehören Reste dazu, gehen die mit. */
export const clearMeal = (plan: readonly Planned[], day: string, today: string): Planned[] => mend(plan.filter((meal) => meal.day !== day), plan, today);
/** Wovon es an diesem Tag Reste geben kann: was am Tag davor gekocht wird oder wurde. Reste von Resten nicht. */
export function leftoverFrom(all: readonly Planned[], day: string): Planned | null {
  const before = mealAt(all, addDays(day, -1));
  return before && !before.leftover && !isAway(before.title) ? before : null;
}
/** „Reste von gestern“. Liegt der Tag davor noch vor uns, wird dann gleich doppelt gekocht. */
export function setLeftover(plan: readonly Planned[], past: readonly Planned[], day: string, today: string): Planned[] {
  const source = leftoverFrom([...past, ...plan], day);
  if (!source) return [...plan];
  return mend([...plan.filter((meal) => meal.day !== day).map((meal) => (meal.day === source.day ? { ...meal, double: true } : meal)), { ...blank(day, source.title), dish: source.dish, leftover: true }], plan, today);
}
/** Ein Gericht auf einen anderen Tag hängen. Steht dort schon etwas, tauschen die beiden; Reste ziehen mit. */
export function moveMeal(plan: readonly Planned[], from: string, to: string, today: string): Planned[] {
  const moved = mealAt(plan, from);
  if (!moved || moved.leftover || from === to) return [...plan];
  const pair = isPair(plan, from), wide = isPair(plan, to) && !pair, left = pair ? [from, addDays(from, 1)] : [from], days = pair ? [to, addDays(to, 1)] : [to];
  // Was im Weg steht, rückt der Reihe nach auf die frei gewordenen Tage.
  const pushed = [...new Set([...days, ...(wide ? [addDays(to, 1)] : [])])].filter((day) => !left.includes(day)), free = [...left, ...(wide ? [addDays(from, 1)] : [])].filter((day) => !days.includes(day));
  const target = new Map<string, string>([...left.map((day, index): [string, string] => [day, days[index]]), ...pushed.map((day, index): [string, string] => [day, free[index] ?? day])]);
  // Zwei Tage auf einen freien: Ist der zweite schon belegt, bleiben die Reste auf der Strecke, nicht das Gericht dort.
  const moving = plan.map((meal) => (target.has(meal.day) ? { ...meal, day: target.get(meal.day)!, moved: true } : { ...meal, moved: false }));
  const clean = moving.filter((meal) => !(meal.moved && meal.leftover && moving.some((other) => other !== meal && other.day === meal.day)));
  return mend(clean.map(({ moved, ...meal }) => (void moved, meal)), plan, today);
}

/** Ein Tag, wie er werden soll. Ohne Titel ist er wieder frei. `before` ist der Stand, den Damon gesehen hat. */
export type Change = { day: string; title: string | null; dish: string | null; leftover: boolean; double: boolean; note: string | null; before: string | null };
const change = (day: string, meal: Planned | null, before: Planned | null): Change => ({ day, title: meal?.title ?? null, dish: meal?.dish ?? null, leftover: meal?.leftover ?? false, double: meal?.double ?? false, note: meal?.note ?? null, before: before?.version ?? null });
const alike = (a: Planned | null, b: Planned | null) => a?.title === b?.title && (a?.leftover ?? false) === (b?.leftover ?? false) && (a?.double ?? false) === (b?.double ?? false) && (a?.note ?? null) === (b?.note ?? null) && (a?.dish ?? null) === (b?.dish ?? null);
/** Was sich zwischen zwei Plänen geändert hat, Tag für Tag. Vergangenes fasst niemand an. */
export function changesBetween(before: readonly Planned[], after: readonly Planned[], today: string): Change[] {
  const days = [...new Set([...before, ...after].map(({ day }) => day))].filter((day) => day >= today).sort();
  return days.flatMap((day) => { const [old, now] = [mealAt(before, day), mealAt(after, day)]; return alike(old, now) ? [] : [change(day, now, old)]; });
}
/** Bei der Übergabe: Was Damon selbst gehalten hat, kommt nur auf Tage, an denen im Haushalt nichts steht. */
export function handedOver(household: readonly Planned[], own: readonly Planned[], today: string): Change[] {
  const free = own.filter(({ day }) => day >= today && !mealAt(household, day));
  return changesBetween(household, mend([...household, ...free], household, today), today);
}
/** Der Plan mit diesen Änderungen. */
export const applied = (plan: readonly Planned[], changes: readonly Change[], from: Planned["from"] = "damon"): Planned[] =>
  sorted([...plan.filter(({ day }) => !changes.some((one) => one.day === day)), ...changes.flatMap(({ day, title, dish, leftover, double, note }) => (title === null ? [] : [{ day, title, dish, leftover, double, note, version: null, from }]))]);

// --- Gerichte ----------------------------------------------------------------

/** Alle Gerichte, die Damon kennt: die aus dem Haushalt, was schon auf dem Plan stand, und der Vorrat. Gibt es eines doppelt, gilt das aus dem Haushalt; was dort fehlt, füllt der Vorrat. */
export function knownDishes(dishes: readonly Dish[], past: readonly Planned[]): Dish[] {
  const found = new Map<string, Dish>(), basics = new Map(BASICS.map((one) => [sameKey(one.title), one]));
  const add = (one: Dish) => {
    const key = sameKey(one.title), like = basics.get(key);
    if (!key || found.has(key)) return;
    found.set(key, !like || like === one ? one : { ...one, minutes: one.minutes ?? like.minutes, portions: one.ingredients.length > 0 ? one.portions : like.portions, suits: one.suits ?? like.suits, keeps: one.keeps || like.keeps,
      ingredients: one.ingredients.length > 0 ? one.ingredients.map((part) => ({ ...part, optional: part.optional || like.ingredients.some((other) => other.optional && sameArticle(other.name, part.name)) })) : like.ingredients, steps: one.steps.length > 0 ? one.steps : like.steps });
  };
  for (const one of dishes) add(one);
  for (const { title, leftover } of past) if (!leftover && !isAway(title)) add(unknownDish(title));
  for (const one of BASICS) add(one);
  return [...found.values()];
}
/** Ein Gericht, von dem nur der Name bekannt ist. */
export const unknownDish = (title: string): Dish => ({ id: null, title: title.trim(), minutes: null, portions: null, suits: null, keeps: reheats(title), ingredients: [], steps: [], own: true, photo: false });
/** „Kartoffelsuppe“ steht im Vorrat als „Kartoffelsuppe mit Würstchen“. Passt genau eines, gilt dessen Rezept; bei „Nudeln“ passen viele, also keines. */
function nearDish(title: string): Dish | null {
  const key = sameKey(title), [like, other] = key.length < 5 || key.includes(" ") ? [] : BASICS.filter((one) => sameKey(one.title).startsWith(`${key} `));
  return like && !other ? { ...like, title: title.trim(), own: true } : null;
}
/** Das Gericht zu einem Eintrag im Plan. „Bratkartoffeln, dazu Gurkensalat“ ist auch eines. */
export function dishFor({ title, dish }: Pick<Planned, "title" | "dish">, dishes: readonly Dish[]): Dish {
  const key = sameKey(title), main = key.split(/,? dazu |, /)[0], found = (dish && dishes.find(({ id }) => id === dish)) || dishes.find((one) => sameKey(one.title) === key) || dishes.find((one) => sameKey(one.title) === main);
  // Stand nur der Name schon einmal auf dem Plan, hilft das nicht weiter.
  return found && (found.id !== null || found.ingredients.length > 0) ? found : nearDish(title) ?? found ?? unknownDish(title);
}
/** Mit welcher Zahl die Mengen malzunehmen sind. */
export const factorFor = ({ portions }: Pick<Dish, "portions">, people: number, double: boolean): number => ((portions ? people / portions : 1) * (double ? 2 : 1));
/** Die Zutaten für diesen Eintrag: so viel wie nötig, und ohne das Weggelassene. Reste brauchen nichts. */
export function ingredientsFor(meal: Pick<Planned, "leftover" | "double" | "note">, dish: Dish, people: number): Ingredient[] {
  if (meal.leftover) return [];
  const factor = factorFor(dish, people, meal.double);
  return dish.ingredients.filter(({ name }) => !isLeftOut(meal.note, name)).map((one) => ({ ...one, amount: scaleAmount(one.amount, factor) }));
}

// --- Zutaten -----------------------------------------------------------------

/**
 * Was Damon über eine Zutat weiss, und vor allem: woher. In den Schrank sehen
 * kann er nicht. „da“ heisst deshalb immer nur, dass jemand es gesagt oder den
 * Einkauf abgeschlossen hat; alles andere ist „vielleicht“ und wird auch so
 * gezeigt.
 */
export type NeedState = "wagen" | "liste" | "da" | "vielleicht" | "fehlt";
export type Source = "abgehakt" | "gekauft" | "gelistet" | "vorrat" | "verbraucht" | "alle" | null;
export type Knowledge = { state: NeedState; source: Source; /** Seit wann Damon das glaubt. */ since: string | null };
export type Need = Ingredient & Knowledge;
/** Was der Nutzer gesagt hat oder ein Einkauf ergeben hat. Das Letzte gilt. */
export type Said = { name: string; day: string; how: "abgehakt" | "gekauft" | "alle" };
export type Pantry = {
  shopping: readonly { name: string }[]; cart: readonly { name: string }[];
  /** Was wann auf der Liste stand (`purchases` in `alltag.ts`). Ob es gekauft wurde, steht dort nicht. */
  bought: readonly Purchase[];
  said: readonly Said[];
  /** Was seitdem gekocht wurde: Dann ist es wohl aufgebraucht. */
  cooked: readonly { day: string; names: readonly string[] }[];
};

/** „Tomaten“ und „Tomate“, „Bio-Milch“ und „Milch“ sind dasselbe. */
export function sameArticle(a: string, b: string): boolean {
  const [one, two] = [a, b].map((name) => sameKey(name).replace(/^(bio|frische[rs]?)[\s-]+/, "").replace(/^salatgurke/, "gurke").replace(/^eier$/, "ei").replace(/(?<=\p{L}{3})(en|e|n|s)$/u, ""));
  return one === two;
}

export function knowledgeOf(name: string, pantry: boolean, { shopping, cart, bought, said, cooked }: Pantry, today: string): Knowledge {
  const has = (list: readonly { name: string }[]) => list.some((one) => sameArticle(one.name, name)), last = <T extends { name: string; day: string }>(list: readonly T[]) => list.filter((one) => sameArticle(one.name, name) && one.day <= today).reduce<T | null>((best, one) => (best && best.day > one.day ? best : one), null);
  if (has(cart)) return { state: "wagen", source: null, since: null };
  if (has(shopping)) return { state: "liste", source: null, since: null };
  const word = last(said), slip = last(bought), newest = word && (!slip || word.day >= slip.day) ? { day: word.day, source: word.how } : slip && { day: slip.day, source: "gelistet" as const };
  if (newest?.source === "alle") return { state: "fehlt", source: "alle", since: newest.day };
  if (newest && daysAgo(newest.day, today) <= keepsFor(name)) {
    const used = pantry ? undefined : cooked.filter(({ day, names }) => day >= newest.day && day < today && names.some((one) => sameArticle(one, name))).map(({ day }) => day).sort().at(-1);
    if (used) return { state: "fehlt", source: "verbraucht", since: used };
    return { state: newest.source === "gelistet" ? "vielleicht" : "da", source: newest.source, since: newest.day };
  }
  return pantry ? { state: "vielleicht", source: "vorrat", since: null } : { state: "fehlt", source: null, since: null };
}
export const needsFor = (ingredients: readonly Ingredient[], pantry: Pantry, today: string): Need[] => ingredients.map((one) => ({ ...one, ...knowledgeOf(one.name, one.pantry, pantry, today) }));
/** Was auf die Liste soll: nur, was fehlt. Was schon draufsteht, nie doppelt, und Vermutetes nur, wenn es jemand antippt. */
export const toBuy = (needs: readonly (ArticleInput & { state: NeedState })[]): ArticleInput[] => needs.filter(({ state }) => state === "fehlt").map(({ name, amount }) => ({ name, amount }));
/** Was die letzten Tage gekocht wurde und damit wohl aufgebraucht ist. Reste und Gerichte ohne bekannte Zutaten verbrauchen nichts. */
export const cookedFrom = (past: readonly Planned[], dishes: readonly Dish[]): Pantry["cooked"] => past.flatMap((meal) => {
  const { ingredients } = dishFor(meal, dishes);
  return meal.leftover || ingredients.length === 0 ? [] : [{ day: meal.day, names: ingredients.map(({ name }) => name) }];
});
export const pantryOf = (book: Pick<MealBook, "shopping" | "cart" | "bought" | "said" | "past">, dishes: readonly Dish[]): Pantry => ({ shopping: book.shopping, cart: book.cart, bought: book.bought, said: book.said, cooked: cookedFrom(book.past, dishes) });

// --- Der Kühlschrank ---------------------------------------------------------

export type Use = { day: string; title: string };
export type StockItem = Need & { place: Place; /** Wofür: jeder Tag einmal, der nächste zuerst. */ uses: Use[] };
/** Alles, was für die geplanten Tage da sein muss. Braucht man etwas zweimal, steht es einmal da, mit der Menge für beide. */
export function stockFor(plan: readonly Planned[], dishes: readonly Dish[], people: number, pantry: Pantry, today: string): StockItem[] {
  const groups: { name: string; amounts: (string | null)[]; pantry: boolean; optional: boolean; uses: Use[] }[] = [];
  for (const meal of sorted(plan)) for (const one of ingredientsFor(meal, dishFor(meal, dishes), people)) {
    const group = groups.find(({ name }) => sameArticle(name, one.name)), use = { day: meal.day, title: meal.title };
    if (!group) { groups.push({ name: one.name, amounts: [one.amount], pantry: one.pantry, optional: one.optional, uses: [use] }); continue; }
    group.amounts.push(one.amount); group.pantry &&= one.pantry; group.optional &&= one.optional;
    if (one.name.length > group.name.length) group.name = one.name;
    if (!group.uses.some((other) => other.day === use.day)) group.uses.push(use);
  }
  return groups.map(({ name, amounts, pantry: basic, optional, uses }) => ({ name, amount: addAmounts(amounts), pantry: basic, optional, uses, place: placeFor(name), ...knowledgeOf(name, basic, pantry, today) }));
}

const WORDS = ["null", "einem", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];
/** „vor drei Wochen“. */
export function agoText(days: number): string {
  const many = (count: number, one: string, more: string) => (count === 1 ? `vor ${one}` : `vor ${WORDS[count] ?? count} ${more}`);
  if (days < 14) return days === 7 ? "vor einer Woche" : many(days, "einem Tag", "Tagen");
  return days < 60 ? many(Math.round(days / 7), "einer Woche", "Wochen") : many(Math.round(days / 30), "einem Monat", "Monaten");
}
const when = (day: string, today: string) => { const days = daysAgo(day, today); return days === 0 ? "heute" : days === 1 ? "gestern" : agoText(days); };
/** Zwei, drei Worte unter dem Namen: was ist damit, und woher weiss Damon das? */
export function knowledgeText({ state, source, since }: Knowledge, today: string): string {
  if (state === "wagen") return "im Wagen";
  if (state === "liste") return "auf der Liste";
  if (source === "abgehakt") return since === today ? "ist da" : `war ${when(since!, today)} da`;
  if (source === "gekauft") return `${when(since!, today)} gekauft`;
  if (source === "gelistet") return `war ${when(since!, today)} auf der Liste`;
  if (source === "vorrat") return "noch im Schrank?";
  if (source === "verbraucht") return "wohl aufgebraucht";
  return source === "alle" ? "ist alle" : "fehlt wohl";
}

// --- Vorschläge --------------------------------------------------------------

export type MealIdea = {
  /** Für `dismissed`: Was abgelehnt ist, kommt für diesen Tag nicht wieder. */
  key: string;
  day: string;
  dish: Dish;
  /** „ohne Pilze“, wenn etwas wegbleiben muss. */
  note: string | null;
  /** Ein Satz: warum gerade das. */
  reason: string;
  needs: Need[];
};
export const ideaKey = (day: string, title: string) => `essen:${day}:${sameKey(title)}`;
/** „Heute nicht“: Dann fragt er heute nicht noch einmal. */
export const MEAL_LATER = "essen:spaeter";
/** Er hat heute schon gefragt. Einmal am Tag reicht. */
export const MEAL_ASKED = "essen:gefragt";
/** Er hat heute schon nach dem Grund für ein Nein gefragt. */
export const MEAL_WHY = "essen:grund";

/** Gleichstand? Dann entscheidet der Tag, sonst stünde immer dasselbe vorn. Kein Zufall: Beim Neuladen bleibt es dabei. */
const shuffle = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) / 9973;
const skyText = ({ wet, high }: Sky) => (wet === "schnee" ? "Es schneit" : wet ? `Es wird nass bei höchstens ${high} Grad` : `Es werden höchstens ${high} Grad`);

/** Höchstens drei Gerichte für diesen Tag, das passendste zuerst, jedes mit seinem eigenen Grund. */
export function mealIdeas(book: MealBook, day: string, count = MAX_MEAL_IDEAS): MealIdea[] {
  const { now, plan, past, people, sky, avoid } = book, today = now.day, dishes = knownDishes(book.dishes, past), pantry = pantryOf(book, dishes), dismissed = new Set(book.dismissed);
  const all = [...past, ...plan], near = (away: number) => all.filter((meal) => meal.day !== day && Math.abs(daysAgo(meal.day, day)) <= away).map(({ title }) => kindOf(title)), next = near(1), close = near(2);
  const off = isDayOff(day), outlook = sky.find((one) => one.day === day), shop = lastShopDay(day, now);

  const rated = dishes.flatMap((dish) => {
    const key = ideaKey(day, dish.title), name = sameKey(dish.title), cooked = all.filter(({ title, leftover }) => !leftover && sameKey(title) === name).map((meal) => meal.day).sort(), { because, without } = fits(dish, avoid);
    if (because || dismissed.has(key) || cooked.some((one) => Math.abs(daysAgo(one, day)) < REST_DAYS)) return [];
    const note = withoutText(without), needs = needsFor(ingredientsFor({ leftover: false, double: false, note }, dish, people), pantry, today);
    // Wer vorher nicht mehr einkaufen kann, dem hilft nur, was wohl da ist; was erst auf der Liste steht, ist es nicht. Eine oder zwei Sachen hat man vielleicht trotzdem: Danach fragt er.
    const missing = needs.filter(({ state, optional }) => !optional && (state === "fehlt" || (shop === null && state === "liste")));
    if (shop === null && (missing.length > 2 || needs.length === 0 || missing.some(({ state }) => state === "liste"))) return [];
    const last = cooked.filter((one) => one < today).at(-1), slow = dish.minutes !== null && dish.minutes > SLOW;
    // Gab es das bisher nur am Wochenende, dauert es wohl länger.
    const leisure = dish.minutes === null && cooked.length > 1 && cooked.every(isDayOff);
    if (!off && ((dish.minutes ?? 0) > LONG || leisure)) return [];

    const main = needs.filter(({ pantry: basic, optional }) => !basic && !optional), there = main.filter(({ state }) => state === "da" || state === "vielleicht"), listed = main.filter(({ state }) => state === "liste" || state === "wagen");
    const reasons: [weight: number, text: string][] = [];
    if (shop === null) { const shut = `${day === today ? "Heute" : "Bis dahin"} haben die Läden zu`; reasons.push([12, missing.length > 0 ? `${shut}. Habt ihr noch ${enumerate(missing.map(({ name }) => name))}?` : `${shut}, dafür müsste aber alles da sein.`]); }
    if (main.length > 0 && there.length === main.length && shop !== null) reasons.push([3.4, "Dafür müsste schon alles da sein."]);
    else if (there.length > 0) reasons.push([0.8 + Math.min(2.2, (there.length * 2.6) / main.length), `Davon ist wohl noch etwas da: ${enumerate(there.slice(0, 3).map((one) => one.name))}.`]);
    if (listed.length > 0) reasons.push([1.2 + Math.min(1.8, (listed.length * 2) / main.length), `Dafür steht schon etwas auf der Liste: ${enumerate(listed.slice(0, 3).map((one) => one.name))}.`]);
    if (outlook && dish.suits === "kalt" && (outlook.high <= COLD || outlook.wet)) reasons.push([2, `${skyText(outlook)}, da passt etwas Warmes.`]);
    if (outlook && dish.suits === "heiss" && outlook.high >= HOT) reasons.push([4, `Bei ${outlook.high} Grad bleibt der Herd besser aus.`]);
    // Was es oft gibt, schmeckt offenbar. Das wächst langsam und ist gedeckelt, sonst käme nichts anderes mehr.
    if (cooked.length > 2) reasons.push([2 + Math.min(1, (cooked.length - 2) * 0.3), "Das gibt es bei euch oft."]);
    if (last) reasons.push([1.6 + Math.min(1.6, daysAgo(last, day) / 28), `Das gab es zuletzt ${agoText(daysAgo(last, today))}.`]);
    if (!off && dish.minutes !== null && dish.minutes <= QUICK) reasons.push([1.2, `Das ist in ${dish.minutes} Minuten fertig.`]);
    if (off && dish.minutes !== null && dish.minutes > LONG) reasons.push([1.8, `${holiday(day) ? "An dem Tag ist frei" : `Am ${formatDay(day).split(",")[0]} ist Zeit`}, es braucht gut eine Stunde.`]);
    if (!last) reasons.push([dish.own ? 1 : 0.2, dish.own ? "Das steht in eurem Rezeptbuch und war lange nicht dran." : dish.minutes ? `Einfach, und in ${dish.minutes} Minuten fertig.` : "Das gab es noch nicht."]);

    const kind = kindOf(dish.title);
    const against = (next.includes(kind) ? 3 : close.includes(kind) ? 1.2 : 0) + (!off && slow ? 1.5 : 0) + (outlook && dish.suits === "heiss" && outlook.high <= COLD ? 2.5 : 0) + (outlook && dish.suits === "kalt" && outlook.high >= HOT ? 4 : 0) + (shop === null ? missing.length * 6 : Math.max(0, missing.length - 3) * 0.3) + without.length * 0.4;
    const score = reasons.reduce((sum, [weight]) => sum + weight, 0) - against + shuffle(key) * 1.1;
    return [{ key, day, dish, note, needs, score, reasons: reasons.sort((a, b) => b[0] - a[0]) }];
  }).sort((a, b) => b.score - a.score);

  const chosen: MealIdea[] = [], kinds = new Set<string>(), used = new Set<string>();
  for (const { key, dish, note, needs, reasons } of rated) {
    const kind = kindOf(dish.title) ?? key;
    if (kinds.has(kind) || chosen.length === count) continue;
    // Zweimal derselbe Satz überzeugt nicht.
    const reason = (reasons.find(([, text]) => !used.has(text)) ?? reasons[0])[1];
    kinds.add(kind); used.add(reason); chosen.push({ key, day, dish, note, needs, reason });
  }
  return chosen;
}

/** Ein Vorschlag für jeden freien Tag, so dass auch die Woche als Ganzes abwechselt. */
export function weekIdeas(book: MealBook): MealIdea[] {
  const ideas: MealIdea[] = [];
  let plan = book.plan;
  for (const day of freeDays(book.plan, book.now)) {
    if (mealAt(plan, day)) continue;
    const [idea] = mealIdeas({ ...book, plan }, day, 1);
    if (!idea) continue;
    ideas.push(idea);
    plan = [...plan, { ...blank(day, idea.dish.title), dish: idea.dish.id, note: idea.note }];
  }
  return ideas;
}

// --- Fragen ------------------------------------------------------------------

/** Vom späten Vormittag an, oder beim nächsten Öffnen danach. */
const ASK_FROM = "10:30";
/** Ab so vielen freien Tagen lohnt es sich, sonntags über die Woche zu reden. */
const WEEK_GAPS = 3;
/** Was Damon heute von sich aus fragt. Einmal am Tag und nicht nach „Heute nicht“. */
export function mealToAsk({ now, plan, dismissed }: Pick<MealBook, "now" | "plan" | "dismissed">): "heute" | "woche" | null {
  if (now.time < ASK_FROM || dismissed.includes(MEAL_LATER) || dismissed.includes(MEAL_ASKED)) return null;
  const free = freeDays(plan, now);
  if (free[0] === now.day) return "heute";
  return weekday(now.day) === 7 && free.length >= WEEK_GAPS && now.time < "21:30" ? "woche" : null;
}
/** Nach einem Nein fragt er kurz nach dem Grund, aber nur einmal am Tag und nicht bei etwas, das es oft gibt. */
export function asksWhy({ past, dismissed }: Pick<MealBook, "past" | "dismissed">, title: string): boolean {
  return !dismissed.includes(MEAL_WHY) && past.filter((meal) => !meal.leftover && sameKey(meal.title) === sameKey(title)).length < 2;
}

// --- Was Damon dazu sagt -----------------------------------------------------

/** „Heute“, „Morgen“, „Dienstag“. Alle Tage hier liegen in der nächsten Woche. */
export const dayName = (day: string, today: string) => relativeDay(day, today).split(",")[0];
/** Dasselbe mitten im Satz: „heute“, „morgen“, „am Dienstag“. */
export const onDay = (day: string, today: string) => { const name = dayName(day, today); return /^(Heute|Morgen|Gestern)$/.test(name) ? name.toLowerCase() : `am ${name}`; };
/** „von gestern“, „von heute“, „vom Dienstag“: woher die Reste sind. */
export const fromDay = (day: string, today: string) => { const name = dayName(day, today); return /^(Heute|Morgen|Gestern)$/.test(name) ? `von ${name.toLowerCase()}` : `vom ${name}`; };
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** So steht es auf der Karte und im Satz: „Reste: Lasagne“. */
export const mealName = ({ title, leftover }: Pick<Planned, "title" | "leftover">) => (leftover && title !== "Reste" ? `Reste: ${title}` : title);
export const isFree = (day: string, today: string) => (day === today ? "Für heute steht noch nichts fest." : `${dayName(day, today)} ist noch frei.`);

/** Nach dem Eintragen: was jetzt wo steht, was dafür fehlt, und bis wann es her muss. */
export function plannedText(meal: Planned, needs: readonly Need[], now: Now, canShop = true): string {
  const today = now.day, at = capital(onDay(meal.day, today)), note = meal.note && /^ohne /.test(meal.note) ? `, ${meal.note}` : "", planned = meal.leftover ? `${at} gibt es Reste${meal.title === "Reste" ? "" : `: ${meal.title}`}.` : meal.double ? `${at} gibt es ${meal.title}${note}, ${onDay(addDays(meal.day, 1), today)} dann die Reste.` : `${at} gibt es ${meal.title}${note}.`;
  if (meal.leftover) return `${planned} Dafür brauchst du nichts.`;
  const missing = toBuy(needs).map(({ name }) => name), shop = lastShopDay(meal.day, now);
  if (needs.length === 0) return planned;
  if (missing.length === 0) return `${planned} ${needs.some(({ state }) => state === "liste" || state === "wagen") ? "Was noch fehlt, steht schon auf der Liste." : "Dafür müsste alles da sein."}`;
  const hurry = shop !== null && shop < meal.day ? ` ${dayName(meal.day, today)} haben die Läden zu, kauf also spätestens ${onDay(shop, today)} ein.` : "";
  const some = missing.length > 4 ? `${missing.slice(0, 3).join(", ")} und ${WORDS[missing.length - 3] ?? missing.length - 3} weitere Sachen` : enumerate(missing);
  return `${planned} Dafür fehlt wohl noch: ${some}.${canShop ? " Soll das auf die Einkaufsliste?" : ""}${hurry}`;
}
/** Nach dem Umhängen. */
export function movedText(before: readonly Planned[], after: readonly Planned[], from: string, to: string, today: string): string {
  const now = mealAt(after, to), back = mealAt(after, from), lost = before.filter(({ leftover }) => leftover).length > after.filter(({ leftover }) => leftover).length ? " Die Reste passten da nicht mehr hin." : "";
  return (back && !back.leftover ? `Getauscht: ${capital(onDay(to, today))} gibt es ${now?.title}, ${onDay(from, today)} ${back.title}.` : `${now?.title} gibt es jetzt ${onDay(to, today)}.`) + lost;
}
/** Nach dem Streichen. Gingen Reste mit, steht das dabei. */
export function afterClear(before: readonly Planned[], after: readonly Planned[], day: string, today: string): string {
  const gone = mealAt(before, day), lost = before.filter((meal) => meal.day !== day && meal.leftover && !mealAt(after, meal.day));
  return `${gone ? mealName(gone) : "Das"} ist gestrichen. ${dayName(day, today)} ist wieder frei${lost.length > 0 ? `, und ${onDay(lost[0].day, today)} gibt es damit auch keine Reste` : ""}.`;
}
/** „Was gibt es heute?“ */
export function answerFor(book: Pick<MealBook, "plan" | "now">, day: string): string {
  const meal = mealAt(book.plan, day), today = book.now.day, at = capital(onDay(day, today));
  if (!meal) return `${at} ist noch nichts geplant.`;
  return `${at} gibt es ${meal.leftover ? `Reste${meal.title === "Reste" ? "" : `: ${meal.title}`}` : `${meal.title}${meal.note && /^ohne /.test(meal.note) ? `, ${meal.note}` : ""}`}.`;
}
/** Geplant, aber ohne Zutaten: Dann weiß niemand, was dafür da sein muss. Das sagt er auch so. */
export const withoutIngredients = (plan: readonly Planned[], dishes: readonly Dish[]): string[] => [...new Set(plan.filter((meal) => !meal.leftover && !isAway(meal.title) && dishFor(meal, dishes).ingredients.length === 0).map(({ title }) => title))];
/** Vor dem offenen Kühlschrank. Der Satz erklärt die drei Arten, damit niemand eine Vermutung für Wissen hält. */
export function stockText(stock: readonly StockItem[], { planned = stock.length > 0, bare = [] }: { planned?: boolean; /** Gerichte ohne Zutaten. */ bare?: readonly string[] } = {}): string {
  const bares = bare.length === 1 ? "ein Gericht ist" : `${WORDS[bare.length] ?? bare.length} Gerichte sind`, open = bare.length > 0 ? `${capital(bares)} noch ohne Zutaten.` : "";
  const count = (state: NeedState) => stock.filter((one) => one.state === state).length, missing = count("fehlt"), guessed = count("vielleicht");
  if (stock.length === 0) return open ? `${open} Schreibt sie in der Woche dazu.` : planned ? "Für die geplanten Tage muss nichts da sein." : "Hier steht, was für die geplanten Tage da sein muss. Noch ist nichts geplant.";
  const listed = count("liste") + count("wagen") > 0, lacks = `${missing === 1 ? "Eine Sache fehlt" : `${capital(WORDS[missing] ?? String(missing))} Sachen fehlen`} wohl noch`;
  // Am Telefon liegt die Blase dicht über dem obersten Fach: Mehr als drei Zeilen dürfen es nicht werden.
  if (open) return missing > 0 ? `${lacks}, und ${bares} ohne Zutaten.` : `${open} ${listed ? "Was sonst fehlt, steht auf der Liste." : "Sonst müsste alles da sein."}`;
  const gap = missing > 0 ? `${lacks}.` : listed ? "Was noch fehlt, steht auf der Liste." : "Für die geplanten Tage müsste alles da sein.";
  return `${gap}${guessed > 0 ? " Was blass ist, vermute ich nur." : ""}`;
}
