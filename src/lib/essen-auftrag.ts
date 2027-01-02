import "server-only";

import { dismissedKeys } from "@/lib/aufgaben";
import { isFree, MEAL_LATER, mealAt, mealIdeas, mealToAsk, readTitle, type MealBook, type Planned } from "@/lib/essen";
import { afterNo, afterSet, afterWeek, answerReplies, insteadOf, mealRemark, whichReplies, whyReplies } from "@/lib/essen-antworten";
import type { MealStep } from "@/lib/essen-daten";
import { loadBook } from "@/lib/essen-laden";
import { mealWish } from "@/lib/essen-verstehen";
import { sameKey } from "@/lib/gerichte";
import * as handeln from "@/lib/handeln";
import type { Outcome } from "@/lib/handeln";
import type { Today } from "@/lib/heute";
import { nowLocal } from "@/lib/zeit";
import type { Remark, Reply, Said } from "@/wohnung/vertrag";

/**
 * Was die Wohnung zum Essen auslöst (`{ do: "meal" }` im Vertrag). Getan wird es
 * in `handeln.ts`; hier kommt dazu, was sich daraus als Nächstes ergibt: fehlende
 * Zutaten auf die Liste, für zwei Tage kochen, oder woran es lag.
 */

const say = (outcome: Outcome, replies: readonly Reply[] = [], more = ""): Said =>
  outcome.ok ? { ok: true, text: `${outcome.text}${more}`, ...(outcome.undo && { undo: outcome.undo }), ...(replies.length > 0 && { replies }) } : { ok: false, text: outcome.error };
/** Mit dem Plan von jetzt: Erst danach ist klar, was noch fehlt. */
const then = async (outcome: Outcome, next: (book: MealBook) => { replies: readonly Reply[]; more?: string; text?: string } | null): Promise<Said> => {
  if (!outcome.ok) return say(outcome);
  const found = next(await loadBook());
  return found?.text ? { ...say(outcome, found.replies), text: found.text } : say(outcome, found?.replies, found?.more);
};

export async function carryOutMeal(step: MealStep): Promise<Said> {
  switch (step.kind) {
    case "set": return then(await handeln.planMeal(step.day, step, step.seen), (book) => afterSet(book, step.day));
    case "week": return then(await handeln.planWeek(step.meals, step.seen), (book) => ({ replies: afterWeek(book, step.meals.map(({ day }) => day)) }));
    case "leftover": return say(await handeln.planLeftover(step.day, step.seen));
    case "clear": {
      const title = mealAt((await loadBook()).plan, step.day), outcome = await handeln.clearDay(step.day, step.seen);
      // Bei Resten und beim Auswärtsessen liegt es nicht am Gericht.
      if (!title || title.leftover || title.from === "haushalt") return say(outcome);
      return then(outcome, (book) => { const more = afterNo(book, [title.title]); if (!more || !outcome.ok) return null; handeln.restMeals("why"); return { replies: more.replies, more: " Woran lag es?" }; });
    }
    case "swap": return say(await handeln.swapDays(step.from, step.to, step.seen));
    case "no": return then(handeln.declineMeals(step.day, step.titles), (book) => { const more = afterNo(book, step.titles); if (more) handeln.restMeals("why"); return more; });
    case "later":
    case "asked": return say(handeln.restMeals(step.kind));
    case "avoid": return say(await handeln.avoidFood(step.names, step.strict));
    case "allow": return say(await handeln.allowFood(step.names));
    case "why": return { ok: true, text: `Was ist mit ${step.title}?`, replies: whyReplies(await loadBook(), step.title) };
    case "which": return { ok: true, text: "Welche denn?", replies: whichReplies(await loadBook(), step.title) };
    case "stock": return say(handeln.markStock(step.names, step.how));
    case "list": { const outcome = await handeln.addArticles(step.items); return outcome.ok ? { ok: true, text: `${outcome.undo ? "Notiert: " : ""}${outcome.text}.`, ...(outcome.undo && { undo: outcome.undo }) } : { ok: false, text: outcome.error }; }
    case "ingredient": return say(await handeln.changeIngredient(step.title, step));
    case "say": return hear(step.text);
  }
}

type Known = Pick<Today, "now" | "household" | "weather" | "meals">;
const asPlan = (meals: Known["meals"]): Planned[] => meals.map(({ day, title }) => ({ day, ...readTitle(title), dish: null, double: false, note: null, version: null, from: "haushalt" }));

/**
 * Was er heute von sich aus fragt. Ist nichts zu fragen, wird auch nichts geholt. Antwortet der Haushalt gerade
 * nicht, weiss er nicht, ob etwas fehlt, und fragt auch nicht.
 */
export async function mealQuestion(state: Known): Promise<Remark | null> {
  const { now, household, meals } = state;
  if (household.status === "fehler" || !mealToAsk({ now, plan: asPlan(meals), dismissed: [...dismissedKeys(now.day)] })) return null;
  const book = await loadBook(now, state), ask = book.stuck ? null : mealToAsk(book);
  return ask && mealRemark(book, ask);
}
/** Der Hinweis am Nachmittag: nur, wenn für heute noch nichts feststeht und niemand „Heute nicht“ gesagt hat. */
export async function mealHint(state: Known): Promise<string | null> {
  const { now: { day }, household, meals } = state;
  if (household.status === "fehler" || dismissedKeys(day).has(MEAL_LATER) || meals.some((meal) => meal.day === day)) return null;
  const book = await loadBook(state.now, state), names = book.stuck || mealAt(book.plan, day) ? [] : mealIdeas(book, day).map(({ dish }) => dish.title);
  return names.length > 0 ? `${isFree(day, day)} Wie wäre es mit ${names.length > 1 ? `${names.slice(0, -1).join(", ")} oder ` : ""}${names.at(-1)}?` : null;
}

/** Ein getippter Satz übers Essen. Verstanden hat ihn schon der Browser; hier wird es noch einmal geprüft. */
async function hear(text: string): Promise<Said> {
  const wish = mealWish(text, nowLocal());
  switch (wish?.kind) {
    case "frage": return { ok: true, ...answerReplies(await loadBook(), wish.day) };
    case "plan": return { ok: true, text: "Hier geht es hin.", replies: [wish.view === "nicht" ? { label: "Essen wir nicht", meals: { view: "nicht" } } : { label: "Essensplan öffnen", meals: { view: "woche" } }] };
    case "setzen": {
      const book = await loadBook(), old = mealAt(book.plan, wish.day);
      if (old && !book.stuck && sameKey(old.title) !== sameKey(wish.title)) return { ok: true, ...insteadOf(old, wish.title, wish.double, book.now.day) };
      return carryOutMeal({ kind: "set", day: wish.day, title: wish.title, note: null, double: wish.double });
    }
    case "reste": return say(await handeln.planLeftover(wish.day));
    case "nicht": return say(await handeln.avoidFood(wish.names, wish.strict));
    case "wieder": return say(await handeln.allowFood(wish.names));
    default: return { ok: false, text: "Das habe ich nicht verstanden." };
  }
}
