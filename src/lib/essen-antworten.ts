import type { ArticleInput } from "@/lib/artikel";
import {
  answerFor, asksWhy, dishFor, freeDays, fromDay, ingredientsFor, isAway, isFree, knownDishes, leftoverFrom, mealAt, mealIdeas, mealName, needsFor, onDay, pantryOf, PLAN_DAYS, readTitle, sameArticle, toBuy,
  type MealBook, type MealIdea, type Need, type Planned,
} from "@/lib/essen";
import type { MealStep } from "@/lib/essen-daten";
import { dishPicture } from "@/lib/gerichtbild";
import { wareFor } from "@/lib/ware";
import { addDays, weekday } from "@/lib/zeit";
import type { Remark, Reply, ReplyPicture } from "@/wohnung/vertrag";

/**
 * Was man Damon zum Essen antworten kann: seine Frage am Vormittag, was nach
 * dem Eintragen noch offen ist, und warum etwas nicht passte. Alles rein. Die
 * Gerichte stehen als Bild mit Namen da, zum Antippen.
 */

const step = (one: MealStep) => ({ call: { do: "meal", step: one } as const });
export const dishOf = (title: string, rest = false): ReplyPicture => ({ kind: "gericht", name: dishPicture(title), ...(rest && { rest }) });
/** Was es an einem Tag gibt, für alle, die es nur zeigen wollen: `name` ist der ganze Satzteil („Reste: Lasagne“), `title` nur das Gericht. `null`: Es steht nichts fest. */
export type DayMeal = { title: string; name: string; picture: ReplyPicture; /** Reste vom Vortag: muss nur warm werden. */ leftover: boolean };
/** Nimmt den Plan aus `MealBook` ebenso wie `meals` aus `loadToday()`, wo „Reste: Lasagne“ als ein Text steht. */
export function mealOn(meals: readonly { day: string; title: string; leftover?: boolean }[], day: string): DayMeal | null {
  const meal = meals.find((one) => one.day === day); if (!meal) return null;
  const { title, leftover } = meal.leftover === undefined ? readTitle(meal.title) : { title: meal.title, leftover: meal.leftover };
  return { title, name: mealName({ title, leftover }), picture: dishOf(title, leftover), leftover };
}
/** Ein Tag im Plan, wie er in der Küche hängt: „Heute“, „So“. */
export type MealDay = { day: string; name: string; meal: DayMeal | null };
const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
/** Heute und die nächsten sechs Tage, auch die freien. */
export const mealWeek = (meals: Parameters<typeof mealOn>[0], today: string): MealDay[] => Array.from({ length: PLAN_DAYS }, (_, n) => { const day = addDays(today, n); return { day, name: n === 0 ? "Heute" : DAYS[weekday(day) - 1], meal: mealOn(meals, day) }; });
const no: Reply = { label: "Heute nicht", ...step({ kind: "later" }) };

/** Was ein Eintrag braucht, und was Damon darüber weiss. */
export function needsOf(book: MealBook, meal: Planned): Need[] {
  const dishes = knownDishes(book.dishes, book.past);
  return needsFor(ingredientsFor(meal, dishFor(meal, dishes), book.people), pantryOf(book, dishes), book.now.day);
}
/** Alles, was für diese Tage fehlt, jede Sache einmal. */
export function missingFor(book: MealBook, meals: readonly Planned[]): ArticleInput[] {
  const all: ArticleInput[] = [];
  for (const one of meals.flatMap((meal) => toBuy(needsOf(book, meal)))) if (!all.some(({ name }) => sameArticle(name, one.name))) all.push(one);
  return all;
}

// --- Die Frage des Tages -----------------------------------------------------

const pick = ({ day, dish, note }: MealIdea): Reply => ({ label: dish.title, picture: dishOf(dish.title), ...step({ kind: "set", day, title: dish.title, note, double: false, seen: { [day]: null } }) });
/** Drei Gerichte, die Reste von gestern, wenn es welche gibt, und „Heute nicht“. */
export function choices(book: MealBook, day: string): Reply[] {
  const rest = leftoverFrom([...book.past, ...book.plan], day), today = book.now.day;
  return [
    ...mealIdeas(book, day).map(pick),
    ...(rest ? [{ label: day === today ? "Reste von gestern" : `Reste ${fromDay(rest.day, today)}`, picture: dishOf(rest.title, true), ...step({ kind: "leftover", day, seen: { [day]: null } }) }] : []),
  ];
}
/** Was er von sich aus fragt. Ganz ohne passenden Vorschlag führt der Weg in den Plan. */
export function mealRemark(book: MealBook, ask: "heute" | "woche"): Remark {
  const { day } = book.now;
  if (ask === "woche") return { key: "essen", label: "Essen", text: `An ${freeDays(book.plan, book.now).length} Tagen der nächsten Woche steht noch kein Essen fest. Soll ich etwas vorschlagen?`, replies: [{ label: "Ja, zeig mal", meals: { view: "vorschlag" } }, no] };
  const shown = choices(book, day);
  return { key: "essen", label: "Essen", text: shown.length > 0 ? "Für heute steht noch kein Essen fest. Worauf habt ihr Lust?" : isFree(day, day), replies: [...(shown.length > 0 ? shown : [{ label: "Selbst aussuchen", meals: { view: "ideen", day } } satisfies Reply]), no] };
}

// --- Nach einer Handlung -----------------------------------------------------

const toList = (items: ArticleInput[], label = "Ja, auf die Liste"): Reply => ({ label, ...step({ kind: "list", items }) });
/** Nach dem Eintragen: was fehlt, auf die Liste, und was aufgewärmt schmeckt, gern für zwei Tage. */
export function afterSet(book: MealBook, day: string): { more: string; replies: Reply[] } {
  const meal = mealAt(book.plan, day), next = addDays(day, 1);
  if (!meal || meal.leftover || isAway(meal.title)) return { more: "", replies: [] };
  const missing = book.canShop ? missingFor(book, [meal]) : [], twice = !meal.double && dishFor(meal, knownDishes(book.dishes, book.past)).keeps && !mealAt(book.plan, next);
  const replies: Reply[] = [
    ...(missing.length > 0 ? [toList(missing)] : []),
    ...(twice ? [{ label: "Für zwei Tage kochen", ...step({ kind: "set", day, title: meal.title, note: meal.note, double: true, seen: { [day]: meal.title, [next]: null } }) } satisfies Reply] : []),
  ];
  return replies.length > 0 ? { more: missing.length === 0 ? " Soll es gleich für zwei Tage reichen?" : "", replies: [...replies, { label: "Nein, passt so", close: true }] } : { more: "", replies: [] };
}
export function afterWeek(book: MealBook, days: readonly string[]): Reply[] {
  const missing = book.canShop ? missingFor(book, book.plan.filter(({ day }) => days.includes(day))) : [];
  return missing.length > 0 ? [toList(missing), { label: "Nein, noch nicht", close: true }] : [];
}

/** Woran lag es? „Heute nicht“ ist immer mit einem Tipp erledigt. */
export function whyReplies(book: Pick<MealBook, "dishes" | "past">, title: string): Reply[] {
  const { ingredients } = dishFor({ title, dish: null }, knownDishes(book.dishes, book.past));
  return [
    { label: "Nur heute nicht", close: true },
    { label: "Das Gericht mögen wir nicht", picture: dishOf(title), ...step({ kind: "avoid", names: [title], strict: false }) },
    ...(ingredients.length > 0 ? [{ label: "Eine Zutat mögen wir nicht", ...step({ kind: "which", title }) } satisfies Reply] : []),
  ];
}
/** Welche Zutat? Was im Schrank steht, wie Öl und Mehl, ist es selten und kommt zuletzt. */
export function whichReplies(book: Pick<MealBook, "dishes" | "past">, title: string): Reply[] {
  const { ingredients } = dishFor({ title, dish: null }, knownDishes(book.dishes, book.past));
  return [...[...ingredients].sort((a, b) => Number(a.pantry) - Number(b.pantry)).slice(0, 7).map(({ name }): Reply => ({ label: name, picture: { kind: "ware", name: wareFor(name) }, ...step({ kind: "avoid", names: [name], strict: false }) })), { label: "Keine davon", close: true }];
}
/** Nach einem Nein zu mehreren Vorschlägen: War einer dabei, den es nie geben soll? `null`, wenn er heute nicht mehr fragt. */
export function afterNo(book: Pick<MealBook, "dishes" | "past" | "dismissed">, titles: readonly string[]): { text: string; replies: Reply[] } | null {
  const open = titles.filter((title) => asksWhy(book, title));
  if (open.length === 0) return null;
  if (titles.length === 1) return { text: "Gut, dann nicht. Woran liegt es?", replies: whyReplies(book, open[0]) };
  return { text: "Gut, hier sind andere. War etwas dabei, das ihr nicht mögt?", replies: [...open.map((title): Reply => ({ label: title, picture: dishOf(title), ...step({ kind: "why", title }) })), { label: "Nein, nur heute nicht", close: true }] };
}

/** „Was gibt es heute?“ Steht nichts fest, kommen gleich die Vorschläge. */
export function answerReplies(book: MealBook, day: string): { text: string; replies: Reply[] } {
  const meal = mealAt(book.plan, day), text = answerFor(book, day);
  if (meal) return { text, replies: meal.leftover || isAway(meal.title) ? [{ label: "Zum Essensplan", meals: { view: "woche" } }] : [{ label: "Rezept zeigen", picture: dishOf(meal.title), meals: { view: "gericht", day } }, { label: "Zum Essensplan", meals: { view: "woche" } }] };
  const shown = book.stuck ? [] : choices(book, day);
  return { text: shown.length > 0 ? `${text} Wie wäre es damit?` : text, replies: [...shown, { label: "Zum Essensplan", meals: { view: "woche" } }] };
}
/** Auf dem Tag steht schon etwas anderes. Überschrieben wird erst nach einem Ja. */
export function insteadOf(old: Planned, title: string, double: boolean, today: string): { text: string; replies: Reply[] } {
  const { day } = old, seen = { [day]: old.title }, at = onDay(day, today);
  return { text: `${at.charAt(0).toUpperCase()}${at.slice(1)} steht schon ${mealName(old)}. Soll ${title} stattdessen hin?`, replies: [{ label: "Ja, austauschen", picture: dishOf(title), ...step({ kind: "set", day, title, note: null, double, seen }) }, { label: "Nein, so lassen", close: true }] };
}
