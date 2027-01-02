import "server-only";

import { dismiss } from "@/lib/aufgaben";
import { database } from "@/lib/db";
import {
  afterClear, changesBetween, clearMeal, dishFor, ideaKey, knownDishes, leftoverFrom, mealAt, MEAL_ASKED, MEAL_LATER, MEAL_WHY, mealName, movedText, moveMeal, onDay, plannedText, setLeftover, setMeal,
  type Change, type MealBook, type Planned, type Said,
} from "@/lib/essen";
import { forgetStock, rememberStock, saidStock } from "@/lib/essen-ablage";
import { missingFor, needsOf } from "@/lib/essen-antworten";
import type { MealUndo, Seen } from "@/lib/essen-daten";
import { avoidedAs, learn, learnedText, unlearnedText, type Avoided } from "@/lib/essen-geschmack";
import { afterwards, loadBook, loadMeals, withDishes, writeAvoided, writeIngredient, writeMeals, type Tools, type Written } from "@/lib/essen-laden";
import { sameKey } from "@/lib/gerichte";
import type { Outcome } from "@/lib/handeln";
import { loadHousehold } from "@/lib/haushalt";
import { addDays, enumerate, nowLocal, type Now } from "@/lib/zeit";

/**
 * Was mit dem Essen geschehen kann: eintragen, Reste, umhängen, streichen,
 * lernen, abhaken. Einmal für Wohnung, Gespräch und Claude-App. Jeder Schritt
 * sagt in einem Satz, was war, und lässt sich zurücknehmen. Wem der Plan gehört,
 * weiss nur `essen-laden.ts`.
 */

const WEEK = 7;
const STUCK = "Ich erreiche den Haushalt gerade nicht, deshalb kann ich am Plan nichts ändern.";
const failed = (error: string): Outcome => ({ ok: false, error });
const done = (text: string, undo?: Omit<MealUndo, "was">): Outcome => ({ ok: true, text, ...(undo && { undo: { was: "essen", ...undo } }) });
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Warum nichts geschrieben wurde. Was inzwischen dort steht, nennt Damon beim Namen. */
export function refusal(why: Extract<Written, { ok: false }>["why"], days: Extract<Written, { ok: false }>["days"], changes: readonly Change[], today: string): string {
  if (why === "weg") return STUCK;
  const other = days.find(({ day, meal }) => { const wish = changes.find((one) => one.day === day); return why === "haushalt" || (wish && meal?.title !== wish.title); }) ?? days[0];
  if (!other) return "Da hat inzwischen jemand etwas geändert. Sieh noch einmal nach.";
  const at = capital(onDay(other.day, today));
  if (why === "haushalt") return `${at} steht ${other.meal ? mealName(other.meal) : "schon etwas"} aus dem Haushalt. Ändern lässt sich das bisher nur dort.`;
  return other.meal ? `${at} steht inzwischen ${mealName(other.meal)}. Ich habe nichts geändert.` : `${at} ist inzwischen wieder frei. Ich habe nichts geändert.`;
}
/** Steht auf den Tagen noch das, was jemand vor sich hatte? */
export function outdated(plan: readonly Planned[], seen: Seen | undefined, today: string): string | null {
  for (const [day, title] of Object.entries(seen ?? {})) { const meal = mealAt(plan, day); if (sameKey(meal?.title ?? "") !== sameKey(title ?? "")) return refusal("anders", [{ day, meal }], [], today); }
  return null;
}

type Plans = { book: MealBook; before: readonly Planned[]; after: readonly Planned[] };
/** Der gemeinsame Weg jeder Änderung am Plan: holen, ändern, schreiben, und dann in einem Satz sagen, was ist. */
async function changePlan(seen: Seen | undefined, next: (book: MealBook) => readonly Planned[] | string, tell: (plans: Plans) => string, tools: Tools): Promise<Outcome> {
  const book = await loadBook(nowLocal(), undefined, tools), today = book.now.day;
  if (book.stuck) return failed(STUCK);
  const old = outdated(book.plan, seen, today), wanted = old ?? next(book);
  if (typeof wanted === "string") return failed(wanted);
  const changes = await withDishes(changesBetween(book.plan, wanted, today), book, tools);
  if (changes.length === 0) return done(tell({ book, before: book.plan, after: book.plan }));
  const written = await writeMeals(changes, book, tools);
  if (!written.ok) return failed(refusal(written.why, written.days, changes, today));
  return done(tell({ book, before: book.plan, after: afterwards(book, changes) }), { plan: written.undo });
}
const inPlan = (day: string, now: Now) => day >= now.day && day <= addDays(now.day, 13);
const WHEN = "Planen geht für heute und die nächsten zwei Wochen.";

export const planMeal = (day: string, { title, note, double }: { title: string; note: string | null; double: boolean }, seen?: Seen, tools: Tools = {}): Promise<Outcome> => changePlan(
  seen,
  ({ plan, now }) => (inPlan(day, now) ? setMeal(plan, day, { title, note, double }, now.day) : WHEN),
  ({ book, after }) => { const meal = mealAt(after, day); return meal ? plannedText(meal, needsOf(book, meal), book.now, book.canShop) : "Das ist nicht angekommen."; }, tools,
);
/** Mehrere Tage auf einmal, so wie Damon sie vorgeschlagen hat. Belegte Tage bleiben, wie sie sind. */
export const planWeek = (meals: readonly { day: string; title: string; note: string | null }[], seen?: Seen, tools: Tools = {}): Promise<Outcome> => changePlan(
  seen,
  ({ plan, now }) => meals.filter(({ day }) => inPlan(day, now) && !mealAt(plan, day)).reduce<readonly Planned[]>((all, { day, title, note }) => setMeal(all, day, { title, note }, now.day), plan),
  ({ book, before, after }) => {
    const fresh = after.filter(({ day }) => !mealAt(before, day)), missing = missingFor(book, fresh);
    if (fresh.length === 0) return "Da war nichts mehr frei.";
    return `${fresh.length === 1 ? "Ein Tag steht" : `${fresh.length} Tage stehen`} im Plan.${missing.length > 0 ? ` Dafür fehlen wohl noch ${missing.length} Sachen.${book.canShop ? " Sollen die auf die Einkaufsliste?" : ""}` : ""}`;
  }, tools,
);
export const planLeftover = (day: string, seen?: Seen, tools: Tools = {}): Promise<Outcome> => changePlan(
  seen,
  ({ plan, past, now }) => (!inPlan(day, now) ? WHEN : leftoverFrom([...past, ...plan], day) ? setLeftover(plan, past, day, now.day) : "Am Tag davor wird nichts gekocht, wovon etwas übrig wäre."),
  ({ book, after }) => { const meal = mealAt(after, day); return meal ? plannedText(meal, [], book.now) : "Das ist nicht angekommen."; }, tools,
);
export const clearDay = (day: string, seen?: Seen, tools: Tools = {}): Promise<Outcome> => changePlan(
  seen,
  ({ plan, now }) => (mealAt(plan, day) ? clearMeal(plan, day, now.day) : `${capital(onDay(day, now.day))} steht nichts im Plan.`),
  ({ book, before, after }) => afterClear(before, after, day, book.now.day), tools,
);
export const swapDays = (from: string, to: string, seen?: Seen, tools: Tools = {}): Promise<Outcome> => changePlan(
  seen,
  ({ plan, now }) => {
    const meal = mealAt(plan, from);
    if (!meal) return `${capital(onDay(from, now.day))} steht nichts im Plan.`;
    if (meal.leftover) return "Reste gehören zu dem Tag davor. Häng lieber den um.";
    return inPlan(to, now) ? moveMeal(plan, from, to, now.day) : WHEN;
  },
  ({ book, before, after }) => movedText(before, after, from, to, book.now.day), tools,
);

// --- Nein, und was daraus zu lernen ist --------------------------------------

/** Diese Gerichte für diesen Tag nicht. Eine Woche lang schlägt er sie dafür nicht mehr vor. */
export function declineMeals(day: string, titles: readonly string[], { db = database() }: Tools = {}): Outcome {
  const until = addDays(nowLocal().day, WEEK), free = titles.map((title) => ideaKey(day, title));
  for (const key of free) dismiss(key, until, db);
  return done("Gut, dann nicht.", { free });
}
/** Bis morgen ist Ruhe: nach „Heute nicht“, nachdem er gefragt hat, und nachdem er nach dem Grund gefragt hat. */
export function restMeals(what: "later" | "asked" | "why", { db = database() }: Tools = {}): Outcome {
  const key = { later: MEAL_LATER, asked: MEAL_ASKED, why: MEAL_WHY }[what];
  dismiss(key, nowLocal().day, db);
  return done("Gut, dann frage ich heute nicht mehr.", what === "later" ? { free: [key] } : undefined);
}

const mealsNow = async (now: Now, tools: Tools) => { const household = await loadHousehold(); return loadMeals(now, household.status === "da" ? household.data.meals : [], tools); };
const LOST = "Ich erreiche den Haushalt gerade nicht, deshalb konnte ich mir das nicht merken. Sag es mir bitte später noch einmal.";
export async function avoidFood(names: readonly string[], strict: boolean, tools: Tools = {}): Promise<Outcome> {
  const meals = await mealsNow(nowLocal(), tools), before = names.map((name) => avoidedAs(meals.avoid, name)), list = await writeAvoided(names.map((name) => ({ name, strict })), [], meals, tools);
  if (!list) return failed(LOST);
  const known = names.filter((_, index) => before[index] && (before[index].strict || !strict));
  if (known.length === names.length) return done(`${enumerate(names.map(capital))} schlage ich schon nicht mehr vor.`);
  // Zurück heisst: was neu ist, weg; was nur schärfer wurde, wieder wie vorher.
  const learned = learnedNames(names), softer = before.filter((one): one is Avoided => one !== null && !one.strict && strict);
  return done(learnedText(names, strict), { forget: learned, ...(softer.length > 0 && { learn: softer }) });
}
const learnedNames = (names: readonly string[]) => names.reduce<Avoided[]>((list, name) => learn(list, name, false), []).map(({ name }) => name);
export async function allowFood(names: readonly string[], tools: Tools = {}): Promise<Outcome> {
  const meals = await mealsNow(nowLocal(), tools), before = names.flatMap((name) => avoidedAs(meals.avoid, name) ?? []);
  if (before.length === 0) return done(`${enumerate(names.map(capital))} ${names.length === 1 ? "steht" : "stehen"} gar nicht auf der Liste.`);
  if (!(await writeAvoided([], names, meals, tools))) return failed(LOST);
  return done(unlearnedText(enumerate(before.map(({ name }) => name))), { learn: before });
}

// --- Schrank und Rezept ------------------------------------------------------

/** „Hab ich“ und „ist alle“. Ohne `how` weiss Damon danach nichts mehr darüber. */
export function markStock(names: readonly string[], how: "abgehakt" | "alle" | null, { db = database() }: Tools = {}): Outcome {
  const { day } = nowLocal(), old = saidStock(db), stock = names.map((name) => old.find((one) => sameKey(one.name) === sameKey(name)) ?? { name, day, how: null });
  if (how) rememberStock(names.map((name): Said => ({ name, day, how })), db); else for (const name of names) forgetStock(name, db);
  const what = enumerate(names.map(capital)), are = names.length === 1 ? "ist" : "sind";
  return done(how === "abgehakt" ? `Gut, ${what} ${are} da.` : how === "alle" ? `Gemerkt, ${what} ${are} alle.` : `Gut, bei ${what} bin ich mir nicht mehr sicher.`, { stock });
}
/** Nach dem Einkauf: Was im Wagen lag, ist jetzt zu Hause. */
export const rememberBought = (names: readonly string[], db = database()): void => rememberStock(names.map((name): Said => ({ name, day: nowLocal().day, how: "gekauft" })), db);

export async function changeIngredient(title: string, { name, amount, add }: { name: string; amount: string | null; add: boolean }, tools: Tools = {}): Promise<Outcome> {
  const meals = await mealsNow(nowLocal(), tools), had = dishFor({ title, dish: null }, knownDishes(meals.dishes, meals.past)).ingredients.find((one) => sameKey(one.name) === sameKey(name));
  if (meals.stuck) return failed("Ich erreiche den Haushalt gerade nicht, deshalb kann ich am Rezept nichts ändern.");
  if (add === (had !== undefined)) return done(add ? `${capital(name)} steht schon im Rezept.` : `${capital(name)} steht nicht im Rezept.`);
  if (!(await writeIngredient(title, { name: capital(name), amount, add }, meals, tools))) return failed("Das Rezept ließ sich nicht ändern.");
  return done(add ? `${capital(name)} gehört jetzt zu ${title}.` : `${capital(name)} gehört nicht mehr zu ${title}.`, { ingredient: { title, name: capital(name), amount: had?.amount ?? amount, add: !add } });
}

// --- Zurück ------------------------------------------------------------------

export async function takeBackMeal({ plan, learn: again, forget, free, stock, ingredient }: MealUndo, tools: Tools = {}): Promise<Outcome> {
  const { db = database() } = tools, now = nowLocal();
  for (const key of free ?? []) if (key.startsWith("essen:")) db.prepare("DELETE FROM dismissed WHERE key = ?").run(key);
  for (const { name, day, how } of stock ?? []) if (how) rememberStock([{ name, day, how }], db); else forgetStock(name, db);
  if (ingredient) { const outcome = await changeIngredient(ingredient.title, ingredient, tools); if (!outcome.ok) return outcome; }
  if (plan || again || forget) {
    const meals = await mealsNow(now, tools);
    if (meals.stuck) return failed(STUCK);
    if (again || forget) if (!(await writeAvoided(again ?? [], forget ?? [], meals, tools))) return failed(LOST);
    if (plan) {
      const changes = plan.filter(({ day }) => day >= now.day), written = await writeMeals(changes, meals, tools);
      if (!written.ok) return failed(refusal(written.why, written.days, changes, now.day));
    }
  }
  return done("Zurückgenommen.");
}
