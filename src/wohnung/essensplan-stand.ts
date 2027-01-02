import { parseArticles } from "@/lib/artikel";
import {
  applied, changesBetween, clearMeal, dayName, dishFor, factorFor, freeDays, fromDay, ideaKey, isFree, knowledgeText, knownDishes, leftoverFrom, mealAt, mealIdeas, mealName, moveMeal, onDay, pantryOf, planWeek, sameArticle, setLeftover, setMeal,
  stockFor, stockText, toBuy, weekIdeas, withoutIngredients, type MealBook, type MealIdea, type Need, type Planned, type StockItem,
} from "@/lib/essen";
import { dishOf, needsOf } from "@/lib/essen-antworten";
import type { MealStep } from "@/lib/essen-daten";
import { learn, unlearn } from "@/lib/essen-geschmack";
import { mealWish } from "@/lib/essen-verstehen";
import { dishPicture } from "@/lib/gerichtbild";
import { sameKey, type Dish, type Place } from "@/lib/gerichte";
import { wareFor } from "@/lib/ware";
import { addDays, enumerate, weekday } from "@/lib/zeit";
import type { MealPlace, ReplyPicture } from "@/wohnung/vertrag";
import type { Answer, Talk } from "@/wohnung/worte";

/**
 * Was im offenen Essensplan steht: die Karten der Woche, die Vorschläge, das
 * Rezept, der Kühlschrank, und was Damon dazu sagt. Alles rein, die Regeln
 * kommen aus `lib/essen.ts`. Gezeichnet wird in `essensplan.ts`.
 */

/** Wo man im Plan ist. „umhaengen“ gibt es nur hier, dorthin führt kein Verweis. */
export type PlanPlace = MealPlace | { view: "umhaengen"; day: string };
/** Die Woche liegt unten, alles andere darüber: Von dort führt „Zurück“ zu ihr. */
export const isDeep = ({ view }: PlanPlace) => view !== "woche";

const SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const shortDay = (day: string, today: string) => (day === today ? "Heute" : SHORT[weekday(day) - 1]);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const step = (one: MealStep) => ({ call: { do: "meal", step: one } as const });
const week = (label = "Zur Woche"): Answer => ({ label, then: { act: "back" } });
/** Zurück zu dem Satz, der zu dem gehört, was man gerade sieht. */
const FINE: Answer = { label: "Schon gut", close: true };

/** Aus dem Haushalt, der Änderungen von hier noch nicht annimmt: nur zum Ansehen. */
export const isFixed = ({ keeper, stuck }: Pick<MealBook, "keeper" | "stuck">, meal: Planned | null) => stuck || (keeper === "damon" && meal?.from === "haushalt");
/** Was auf dem Tag steht, so wie man es vor sich hat. Steht dort inzwischen etwas anderes, überschreibt es niemand. */
const seenOn = (book: MealBook, ...days: string[]) => ({ seen: Object.fromEntries(days.map((day) => [day, mealAt(book.plan, day)?.title ?? null])) });

// --- Die Woche ---------------------------------------------------------------

export type DayCard = {
  day: string; name: string; /** „6.“ */ date: string;
  label: string; /** Nur bei Resten: wovon. */ from: string; picture: ReplyPicture;
  /** „fest“ steht im Haushalt, „idee“ ist nur vorgeschlagen, „ziel“ nimmt ein umgehängtes Gericht auf, „gewaehlt“ ist dieses Gericht. */
  look: "gericht" | "fest" | "frei" | "idee" | "ziel" | "gewaehlt";
  /** Eine kleine Zeile unter dem Namen: „ohne Pilze“, „aus dem Haushalt“, „Läden zu“. */ note: string;
  /** Reicht für zwei Tage. */ double: boolean;
  /** Ganz ausgesprochen, zum Vorlesen. */ spoken: string;
};
const EMPTY: ReplyPicture = { kind: "gericht", name: "teller" };

export function weekCards(book: MealBook, place: PlanPlace, ideas: readonly MealIdea[] = []): DayCard[] {
  const today = book.now.day;
  return planWeek(book.plan, today).map(({ day, meal, holiday, shops }): DayCard => {
    const at = { day, name: shortDay(day, today), date: `${Number(day.slice(8))}.` }, moving = place.view === "umhaengen", idea = place.view === "vorschlag" && !meal ? ideas.find((one) => one.day === day) : undefined, says = (what: string) => `${dayName(day, today)}, ${what}`;
    if (!meal) {
      if (idea) return { ...at, label: idea.dish.title, from: "", picture: dishOf(idea.dish.title), look: "idee", note: idea.note ?? "", double: false, spoken: says(`Vorschlag: ${idea.dish.title}`) };
      return { ...at, label: moving ? "hierhin" : "noch frei", from: "", picture: EMPTY, look: moving ? "ziel" : "frei", note: holiday ?? (shops ? "" : "Läden zu"), double: false, spoken: says(moving ? "hierhin hängen" : "noch frei") };
    }
    const fixed = isFixed({ ...book, stuck: false }, meal), chosen = moving && place.day === day, look = chosen ? "gewaehlt" : moving && !fixed && !meal.leftover ? "ziel" : fixed ? "fest" : "gericht";
    return { ...at, label: meal.leftover ? "Reste" : meal.title, from: meal.leftover && meal.title !== "Reste" ? meal.title : "", picture: dishOf(meal.title, meal.leftover), look, note: fixed ? "aus dem Haushalt" : meal.note && /^ohne /.test(meal.note) ? meal.note : "", double: meal.double, spoken: says(`${mealName(meal)}${meal.double ? ", für zwei Tage" : ""}`) };
  });
}
/** Lässt sich dieser Tag umhängen, und wohin? */
export const canMove = (book: MealBook, day: string): boolean => { const meal = mealAt(book.plan, day); return meal !== null && !meal.leftover && !isFixed(book, meal); };
export const canTake = (book: MealBook, day: string): boolean => day >= book.now.day && !isFixed(book, mealAt(book.plan, day)) && !mealAt(book.plan, day)?.leftover;

/** Die zwei breiten Felder neben den Tagen. */
export function stockTile(book: MealBook): { text: string; missing: number; names: string } {
  const missing = toBuy(stockOf(book)).map(({ name }) => name), { planned, bare } = aheadOf(book);
  return { missing: missing.length, text: missing.length > 0 ? `${missing.length} ${missing.length === 1 ? "fehlt" : "fehlen"} noch` : bare.length > 0 ? "Zutaten offen" : planned ? "müsste alles da sein" : "noch nichts geplant", names: missing.length > 7 ? `${missing.slice(0, 7).join(", ")} und ${missing.length - 7} weitere` : enumerate(missing) };
}
export const shopTile = ({ shopping, canShop }: MealBook) => ({ text: !canShop ? "nicht verbunden" : shopping.length === 0 ? "nichts zu holen" : `${shopping.length} ${shopping.length === 1 ? "Sache" : "Sachen"}`, names: shopping.slice(0, 5).map(({ name }) => name) });

// --- Ein freier Tag ----------------------------------------------------------

export type IdeaCard = { title: string; picture: ReplyPicture; reason: string; note: string; minutes: string; call: MealStep };
export const ideaCards = (book: MealBook, day: string): IdeaCard[] => mealIdeas(book, day).map(({ dish, reason, note }) => ({
  title: dish.title, picture: dishOf(dish.title), reason, note: note ?? "", minutes: dish.minutes ? `${dish.minutes} Minuten` : "", call: { kind: "set", day, title: dish.title, note, double: false, ...seenOn(book, day) },
}));
/** „Reste von gestern“, wenn es am Tag davor etwas gibt, das sich aufheben lässt. */
export function restCard(book: MealBook, day: string): { label: string; picture: ReplyPicture; call: MealStep } | null {
  const from = leftoverFrom([...book.past, ...book.plan], day), today = book.now.day;
  // Was erst noch gekocht wird und im Haushalt feststeht, lässt sich nicht verdoppeln.
  if (!from || (from.day >= today && isFixed(book, from)) || mealAt(book.plan, day)?.leftover) return null;
  return { label: day === today ? "Reste von gestern" : `Reste ${fromDay(from.day, today)}`, picture: dishOf(from.title, true), call: { kind: "leftover", day, ...seenOn(book, day) } };
}

// --- Das Rezept --------------------------------------------------------------

export type Row = Need & { /** „500 ml, auf der Liste“ */ about: string };
export type Recipe = {
  day: string; meal: Planned; dish: Dish; picture: ReplyPicture;
  /** „Dienstag“, „50 Minuten“, „für 2“ */ facts: string[];
  rows: Row[]; missing: MealStep | null; count: number;
  /** Für zwei Tage kochen: `null`, wenn es hier nichts zu wählen gibt, sonst der Schritt dorthin oder warum es nicht geht. */
  twice: { on: boolean; call: MealStep | null; why: string } | null;
  fixed: boolean;
};
export function recipeOf(book: MealBook, day: string): Recipe | null {
  const meal = mealAt(book.plan, day), today = book.now.day, dishes = knownDishes(book.dishes, book.past);
  if (!meal) return null;
  const dish = dishFor(meal, dishes), fixed = isFixed(book, meal), known = dish.ingredients.length > 0 && !meal.leftover;
  const rows = meal.leftover ? [] : needsOf(book, meal).map((need): Row => ({ ...need, about: [need.amount, knowledgeText(need, today)].filter(Boolean).join(", ") })), missing = toBuy(rows);
  const next = addDays(day, 1), after = mealAt(book.plan, next), rest = after?.leftover && sameKey(after.title) === sameKey(meal.title), people = Math.round(book.people * (meal.double ? 2 : 1));
  return {
    day, meal, dish, picture: dishOf(meal.title, meal.leftover), rows, fixed, count: missing.length,
    facts: [dayName(day, today), ...(meal.leftover ? [] : [dish.minutes && `${dish.minutes} Minuten`, known && (factorFor(dish, book.people, meal.double) !== 1 || dish.portions ? `${people} ${people === 1 ? "Portion" : "Portionen"}` : null)])].filter((one): one is string => Boolean(one)),
    missing: book.canShop && !book.stuck && missing.length > 0 ? { kind: "list", items: missing } : null,
    twice: meal.leftover || fixed ? null : { on: meal.double, why: after && !rest ? `${dayName(next, today)} ist schon belegt` : "", call: after && !rest ? null : { kind: "set", day, title: meal.title, note: meal.note, double: !meal.double, ...seenOn(book, day, next) } },
  };
}
/** Jemand tippt eine Zutat im Rezept an. */
export function aboutIngredient({ stuck }: Pick<MealBook, "stuck">, { title }: Pick<Planned, "title">, { name, amount, about }: Row): Talk {
  return { text: `${name}${about ? `: ${about}` : ""}.`, answers: stuck ? [FINE] : [{ label: "Mögen wir nicht", ...step({ kind: "avoid", names: [name], strict: false }) }, { label: "Weglassen", ...step({ kind: "ingredient", title, name, amount, add: false }) }, FINE] };
}
/** „hab ich“ und wieder zurück. Was jemand gesagt hat, kann er auch zurücknehmen. */
export const haveStep = ({ name, state }: Pick<Need, "name" | "state">): MealStep => ({ kind: "stock", names: [name], how: state === "da" ? null : "abgehakt" });

// --- Der Kühlschrank ---------------------------------------------------------

export const stockOf = (book: MealBook): StockItem[] => { const dishes = knownDishes(book.dishes, book.past); return stockFor(book.plan.filter(({ day }) => day >= book.now.day), dishes, book.people, pantryOf(book, dishes), book.now.day); };
/** Ist überhaupt etwas geplant, und welche Gerichte davon haben noch keine Zutaten? */
export const aheadOf = (book: MealBook): { planned: boolean; bare: string[] } => { const plan = book.plan.filter(({ day }) => day >= book.now.day); return { planned: plan.length > 0, bare: withoutIngredients(plan, knownDishes(book.dishes, book.past)) }; };
export const ZONES: readonly [Place, string][] = [["kuehl", "Kühlschrank"], ["gemuese", "Gemüsefach"], ["vorrat", "Vorratsschublade"]];
const RANK = { fehlt: 0, vielleicht: 1, liste: 2, wagen: 2, da: 3 } as const;
export type Zone = { place: Place; name: string; items: StockItem[]; note: string; missing: boolean };
/** Was fehlt, steht in jedem Fach vorn. */
export const zonesOf = (stock: readonly StockItem[], open = false): Zone[] => ZONES.map(([place, name]) => {
  const items = stock.filter((one) => one.place === place).map((one, n) => ({ one, n })).sort((a, b) => RANK[a.one.state] - RANK[b.one.state] || a.n - b.n).map(({ one }) => one), missing = items.filter(({ state }) => state === "fehlt").length, listed = items.filter(({ state }) => state === "liste" || state === "wagen").length;
  return { place, name, items, missing: missing > 0, note: missing > 0 ? `${missing} ${missing === 1 ? "fehlt" : "fehlen"}` : items.length === 0 ? (open ? "" : "hier fehlt nichts") : listed > 0 ? `${listed} auf der Liste` : "müsste da sein" };
});
/** Jemand tippt etwas im Kühlschrank an. */
export function aboutStock(book: MealBook, item: StockItem): Talk {
  const { name, state, source, amount, uses } = item, today = book.now.day, [first, ...more] = uses, what = `für ${first.title}${more.length > 0 ? ` und ${more.length === 1 ? more[0].title : `${more.length} weitere Tage`}` : ` ${onDay(first.day, today)}`}`;
  const need = `${amount ? `${amount}${/^\d+$/.test(amount) ? " Stück" : ""} ` : ""}${what}.`, known = knowledgeText(item, today);
  const have: Answer = { label: "Haben wir", ...step({ kind: "stock", names: [name], how: "abgehakt" }) }, buy: Answer[] = book.canShop && !book.stuck ? [{ label: "Auf die Liste", ...step({ kind: "list", items: [{ name, amount }] }) }] : [], gone: Answer = { label: "Ist alle", call: { do: "meal", step: { kind: "stock", names: [name], how: "alle" } } };
  if (state === "liste" || state === "wagen") return { text: `${name}: ${known}, ${need}`, answers: [have, FINE] };
  if (state === "da") return { text: `${name}: ${known}. Gebraucht wird es ${what}.`, answers: [gone, FINE] };
  return { text: `${name}: ${need} ${source === "vorrat" ? "Das hat man meistens da, sicher weiß ich es nicht." : source ? `${capital(known)}, mehr weiß ich nicht.` : "Habt ihr das da?"}`, answers: [have, ...buy, ...(state === "fehlt" ? [] : [gone]), FINE] };
}

// --- Essen wir nicht ---------------------------------------------------------

export function aboutAvoided(name: string, strict: boolean): Talk {
  const again: Answer = { label: "Doch wieder", ...step({ kind: "allow", names: [name] }) };
  return strict
    ? { text: `${name} vertragt ihr nicht. Das schlage ich nie vor, auch nicht als Zutat.`, answers: [again, FINE] }
    : { text: `${name} schlage ich nicht vor. Wie ist es damit?`, answers: [again, { label: "Vertragen wir nicht", ...step({ kind: "avoid", names: [name], strict: true }) }, FINE] };
}

// --- Was Damon dazu sagt -----------------------------------------------------

const STUCK = "Ich erreiche den Haushalt gerade nicht. Das ist der Plan von vorhin.";
/** Der Satz zu dem, was man gerade sieht. `wide`: Am breiten Bildschirm ist Platz für mehr Antworten. */
export function talkAt(book: MealBook, place: PlanPlace, { ideas = [], round = 0, wide = false }: { ideas?: readonly MealIdea[]; /** Wie oft er schon andere gezeigt hat. */ round?: number; wide?: boolean } = {}): Talk {
  const today = book.now.day, never: Answer = { label: "Essen wir nicht", meals: { view: "nicht" } };
  switch (place.view) {
    case "woche": {
      const free = freeDays(book.plan, book.now), close: Answer = { label: "Zurück", then: { act: "back" } };
      if (book.stuck) return { text: STUCK, answers: [never, close] };
      if (free.length === 0) return { text: "Die Woche ist voll. Im Kühlschrank siehst du, was ihr dafür braucht.", answers: [never, close] };
      const days = free.length > 3 ? `${capital(onDay(free[0], today))} und an ${free.length - 1} weiteren Tagen` : capital(enumerate(free.map((day) => onDay(day, today))));
      return { text: `${days} ist noch nichts geplant. Soll ich etwas vorschlagen?`, answers: [{ label: "Ja, zeig mal", meals: free.length === 1 ? { view: "ideen", day: free[0] } : { view: "vorschlag" } }, never, close] };
    }
    case "vorschlag": {
      if (ideas.length === 0) return { text: "Mir fällt gerade nichts ein, was passt. Tipp auf einen freien Tag und sag mir, worauf ihr Lust habt.", answers: [week()] };
      return { text: "So könnte es gehen. Tipp an, was nicht passt, dann überlege ich mir etwas anderes.", answers: [{ label: "So übernehmen", ...step({ kind: "week", meals: ideas.map(({ day, dish, note }) => ({ day, title: dish.title, note })), ...seenOn(book, ...ideas.map(({ day }) => day)) }) }, week()] };
    }
    case "ideen": {
      const { day } = place, meal = mealAt(book.plan, day), shown = mealIdeas(book, day).map(({ dish }) => dish.title);
      if (shown.length === 0) return { text: `${round > 0 ? "Mehr fällt mir dafür nicht ein." : `${isFree(day, today)} Mir fällt gerade nichts Passendes ein.`} Tippt einfach ein Gericht ein.`, answers: [never, week()] };
      return { text: round > 0 ? "Oder lieber davon etwas?" : meal ? `Was soll es ${onDay(day, today)} stattdessen geben?` : `${isFree(day, today)} Worauf habt ihr Lust?`, answers: [{ label: "Andere zeigen", ...step({ kind: "no", day, titles: shown }) }, ...(wide ? [never] : []), week()] };
    }
    case "umhaengen": return { text: "Auf welchen Tag? Hängt dort schon etwas, tauschen die beiden.", answers: [{ label: "Doch nicht", then: { act: "back" } }] };
    case "gericht": return talkOfRecipe(book, place.day);
    case "schrank": {
      const stock = stockOf(book), missing = toBuy(stock);
      return { text: book.stuck ? STUCK : stockText(stock, aheadOf(book)), answers: [...(missing.length > 0 && book.canShop && !book.stuck ? [{ label: "Fehlendes auf die Liste", ...step({ kind: "list", items: missing }) } satisfies Answer] : []), week()] };
    }
    case "nicht": return { text: book.avoid.length === 0 ? "Hier steht noch nichts. Was esst ihr nicht? Ich lerne es auch von selbst dazu." : "Das schlage ich nicht vor. Selbst eintragen könnt ihr es trotzdem.", answers: [week()] };
  }
}
function talkOfRecipe(book: MealBook, day: string): Talk {
  const recipe = recipeOf(book, day), today = book.now.day;
  if (!recipe) return { text: isFree(day, today), answers: [{ label: "Etwas aussuchen", meals: { view: "ideen", day } }, week()] };
  const { meal, rows, count, fixed } = recipe, back = week("Zurück"), strike: Answer = { label: "Streichen", ...step({ kind: "clear", day, ...seenOn(book, day) }) }, move: Answer = { label: "Umhängen", then: { act: "plan", what: "umhaengen" } };
  const answers = fixed ? [back] : meal.leftover ? [strike, back] : [move, strike, back];
  if (meal.leftover) return { text: `Das sind die Reste ${meal.title === "Reste" ? "vom Tag davor" : fromDay(addDays(day, -1), today)}. Dafür braucht ihr nichts.`, answers };
  if (fixed) return { text: book.stuck ? STUCK : "Das steht so im Haushalt. Ändern geht bisher nur dort.", answers };
  if (rows.length === 0) return { text: `Was gehört zu ${meal.title}? Schreib die Zutaten dazu, dann weiß ich, was fehlt.`, answers };
  return { text: count > 0 ? "Hakt ab, was da ist. Was hohl ist, fehlt wohl noch." : rows.some(({ state }) => state === "liste" || state === "wagen") ? "Was fehlt, steht auf der Liste." : "Dafür müsste alles da sein.", answers };
}
/** Was im Feld steht, solange es leer ist. */
export const askAt = ({ view }: PlanPlace): string => ({ woche: "Zum Beispiel: Morgen Lasagne", vorschlag: "Zum Beispiel: Morgen Lasagne", umhaengen: "Zum Beispiel: Morgen Lasagne", ideen: "Oder tippt ein Gericht ein", gericht: "Zutat dazuschreiben", schrank: "Was fehlt noch?", nicht: "Was esst ihr nicht?" })[view];

/** Ein getippter Satz im offenen Plan. `null`: Damit hat der Plan nichts zu tun. */
export function readField(text: string, book: MealBook, place: PlanPlace): MealStep[] | null {
  const wish = mealWish(text, book.now);
  if (wish) return [{ kind: "say", text }];
  if (place.view === "ideen") return [{ kind: "set", day: place.day, title: capital(text.trim()).slice(0, 120), note: null, double: false, ...seenOn(book, place.day) }];
  if (place.view === "gericht") { const meal = mealAt(book.plan, place.day); return meal && !meal.leftover ? parseArticles(text).slice(0, 10).map(({ name, amount }) => ({ kind: "ingredient", title: meal.title, name, amount, add: true })) : null; }
  if (place.view === "nicht") { const names = parseArticles(text).map(({ name }) => name.slice(0, 60)).slice(0, 10); return names.length > 0 ? [{ kind: "avoid", names, strict: false }] : null; }
  return null;
}

// --- Gleich sehen, was man getan hat -----------------------------------------

/** Das Buch, wie es nach diesem Schritt sein wird. So ist sofort zu sehen, was man antippt, auch wenn der Server noch arbeitet. */
export function foresee(book: MealBook, one: MealStep): MealBook {
  const today = book.now.day, plan = (next: readonly Planned[]) => ({ ...book, plan: applied(book.plan, changesBetween(book.plan, next, today), book.keeper).map((meal) => { const old = mealAt(book.plan, meal.day); return old && old.title === meal.title && old.leftover === meal.leftover && old.double === meal.double ? old : meal; }) });
  switch (one.kind) {
    case "set": return plan(setMeal(book.plan, one.day, one, today));
    case "week": return plan(one.meals.filter(({ day }) => !mealAt(book.plan, day)).reduce<readonly Planned[]>((all, meal) => setMeal(all, meal.day, meal, today), book.plan));
    case "leftover": return plan(setLeftover(book.plan, book.past, one.day, today));
    case "clear": return plan(clearMeal(book.plan, one.day, today));
    case "swap": return plan(moveMeal(book.plan, one.from, one.to, today));
    case "no": return { ...book, dismissed: [...book.dismissed, ...one.titles.map((title) => ideaKey(one.day, title))] };
    case "avoid": return { ...book, avoid: one.names.reduce((list, name) => learn(list, name, one.strict), [...book.avoid]) };
    case "allow": return { ...book, avoid: one.names.reduce((list, name) => unlearn(list, name), [...book.avoid]) };
    case "stock": { const { how } = one, rest = book.said.filter((word) => !one.names.some((name) => sameArticle(name, word.name))); return { ...book, said: how ? [...rest, ...one.names.map((name) => ({ name, day: today, how }))] : rest }; }
    case "list": return { ...book, shopping: [...book.shopping, ...one.items.filter(({ name }) => !book.shopping.some((other) => sameArticle(other.name, name))).map(({ name }) => ({ name }))] };
    default: return book;
  }
}
/** Was für die ganze Woche vorgeschlagen ist. `skipped`: was man dort schon weggetippt hat. */
export const proposals = (book: MealBook, skipped: readonly string[]): MealIdea[] => weekIdeas({ ...book, dismissed: [...book.dismissed, ...skipped] });
/** Wo ein langes Wort getrennt werden darf: „Kartoffel-suppe“. Nicht jeder Browser kann das auf Deutsch von selbst. */
const PARTS = /(?<=\p{L}{4})(suppe|salat|auflauf|eintopf|pfanne|gratin|püree|nudeln|spätzle|kuchen|taschen|kartoffeln|schmarrn|gemüse|omelett|frühstück|quark|knödel|frikadellen|kraut|stäbchen|würstchen|curry|spalten|platten|pulver|käse|brühe|milch|tomaten|zwiebeln?|schnitzel|braten|brötchen|würfel|soße|lasagne)/giu;
export const broken = (name: string) => name.replace(/\p{L}{9,}/gu, (word) => word.replace(PARTS, "\u00AD$1"));
/** „Pilze“ ist eine Ware, „Pilzrisotto“ ein Gericht: Auf der Liste steht beides. */
export const avoidedPicture = (name: string): ReplyPicture => (dishPicture(name) === "teller" && wareFor(name) !== "tasche" ? { kind: "ware", name: wareFor(name) } : dishOf(name));
