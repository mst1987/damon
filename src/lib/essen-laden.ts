import "server-only";

import type { DatabaseSync } from "node:sqlite";

import { purchases, rememberArticles } from "@/lib/alltag";
import { dismissedKeys, saveSetting, setting } from "@/lib/aufgaben";
import { database } from "@/lib/db";
import { applied, dishFor, handedOver, isAway, knownDishes, LOOK_BACK, mealAt, PLAN_DAYS, readTitle, type Change, type MealBook, type Planned, type Sky } from "@/lib/essen";
import { changeMeals, dropDishes, dropOwnPlan, keepAvoided, keepDish, ownMeals, rememberMeals, saidStock, storedAvoided, storedDishes, storedMeals } from "@/lib/essen-ablage";
import { MAX_PHOTO, parseAvoided, parseDish, parseDishes, parseHouseholdDays, parsePlan, photoType, toHouseholdDay, toRecipe, type HouseholdDay } from "@/lib/essen-daten";
import { learn, unlearn, type Avoided } from "@/lib/essen-geschmack";
import { sameKey, type Dish } from "@/lib/gerichte";
import { exchange, fetchPhoto, loadHousehold } from "@/lib/haushalt";
import type { Meal } from "@/lib/haushalt-daten";
import { loadWeather } from "@/lib/wetter";
import { outlookFor, type Hour } from "@/lib/wetter-regeln";
import { addDays, nowLocal, type Now } from "@/lib/zeit";

/**
 * Wem der Essensplan gehört, und der Weg dorthin. Plan, Rezepte und „essen wir
 * nicht“ liegen im Haushalt (`/api/damon/essen`, `gerichte`, `abneigungen`).
 * Solange die Gegenstelle die Aufrufe nicht kennt (404), hält Damon alles
 * selbst vor und übergibt es einmal, sobald sie antwortet. Überschrieben wird
 * dabei nichts. Antwortet sie danach einmal nicht, gilt das zuletzt Gelesene,
 * und geändert wird so lange nichts.
 */

export type Talk = typeof exchange;
type Memory = {
  /** Wann die Gegenstelle zuletzt sagte, dass sie das nicht kennt. */ missing: number;
  dishes: { at: number; list: Dish[] } | null;
  /** Der zuletzt gemerkte Plan, damit nicht jedes Laden schreibt. */ mirror: string;
  handing: Promise<boolean> | null;
};
export const freshMemory = (): Memory => ({ missing: -Infinity, dishes: null, mirror: "", handing: null });
const shared = globalThis as unknown as { damonEssen?: Memory };
/** In den Tests kommen Gegenstelle, Datenbank und Gedächtnis von dort. */
export type Tools = { talk?: Talk; db?: DatabaseSync; memory?: Memory };
const toolsOf = ({ talk = exchange, db = database(), memory = (shared.damonEssen ??= freshMemory()) }: Tools): Required<Tools> => ({ talk, db, memory });

const HOUR = 3_600_000, DISHES_FOR = 600_000, AHEAD = 20, MAX_AVOIDED_NAME = 60;
const KEEPER = "essen-ort";
const byHousehold = (db: DatabaseSync) => setting(KEEPER, db) === "haushalt";

export type Meals = Pick<MealBook, "keeper" | "stuck" | "people" | "plan" | "past" | "dishes" | "avoid">;

/** Die Tage aus `GET heute`. Mehr sagt ein älterer Stand des Haushalts nicht, und ändern lassen sie sich von hier nicht. */
const shownMeals = (meals: readonly Meal[]): Planned[] => meals.map(({ day, title }) => { const read = readTitle(title); return { day, title: read.title, leftover: read.leftover, dish: null, double: false, note: null, version: null, from: "haushalt" }; });
const split = (meals: readonly Planned[], today: string) => ({ plan: meals.filter(({ day }) => day >= today), past: meals.filter(({ day }) => day < today) });

/** Damons eigene Fassung: seine Tage, und wo im Haushalt etwas steht, das. */
function ownBook(now: Now, shown: readonly Meal[], db: DatabaseSync): Meals {
  const theirs = shownMeals(shown).filter(({ day }) => day >= now.day), own = ownMeals(now.day, db).filter(({ day }) => !mealAt(theirs, day));
  return { keeper: "damon", stuck: false, people: 2, plan: [...own, ...theirs].sort((a, b) => a.day.localeCompare(b.day)), past: storedMeals(addDays(now.day, -LOOK_BACK), addDays(now.day, -1), db), dishes: storedDishes(db), avoid: storedAvoided(db) };
}
/** Der Haushalt antwortet nicht. Auch dann gilt die letzte Liste dessen, was nicht auf den Tisch kommt. */
function lastKnown(now: Now, { db, memory }: Required<Tools>): Meals {
  const meals = storedMeals(addDays(now.day, -LOOK_BACK), addDays(now.day, AHEAD), db).filter(({ from, day }) => from === "haushalt" || day < now.day);
  return { keeper: "haushalt", stuck: true, people: 2, ...split(meals, now.day), dishes: memory.dishes?.list ?? [], avoid: storedAvoided(db) };
}

export async function loadMeals(now: Now, shown: readonly Meal[], given: Tools = {}): Promise<Meals> {
  const tools = toolsOf(given), { talk, db, memory } = tools, at = Date.now();
  const mine = () => (byHousehold(db) ? lastKnown(now, tools) : ownBook(now, shown, db));
  if (at - memory.missing < HOUR) return mine();

  const since = addDays(now.day, -LOOK_BACK), known = memory.dishes && at - memory.dishes.at < DISHES_FOR ? memory.dishes.list : null;
  const [days, recipes, never] = await Promise.all([talk(`essen?von=${since}&bis=${addDays(now.day, AHEAD)}`), known ? null : talk("gerichte"), talk("abneigungen")]);
  if ([days, recipes, never].some((answer) => answer?.status === 404)) { memory.missing = at; return mine(); }
  const plan = days?.status === 200 ? parsePlan(days.body) : null, dishes = known ?? (recipes?.status === 200 ? parseDishes(recipes.body) : null), avoid = never?.status === 200 ? parseAvoided(never.body) : null;
  // Was nicht auf den Tisch kommt, gilt sofort, auch wenn der Rest nicht kam oder der Umzug noch aussteht.
  const alsoTheirs = () => { if (avoid) mirrorAvoided(byHousehold(db) ? avoid : avoid.reduce((list, { name, strict }) => learn(list, name, strict), storedAvoided(db)), db); };
  if (!plan || !dishes || !avoid) { alsoTheirs(); return mine(); }
  if (!known) memory.dishes = { at, list: dishes };

  if (!byHousehold(db)) {
    memory.handing ??= handOver(now, { plan: plan.meals, avoid }, tools).finally(() => { memory.handing = null; });
    if (await memory.handing) return loadMeals(now, shown, given);
    alsoTheirs();
    return mine();
  }
  alsoTheirs();
  const mirror = JSON.stringify(plan.meals);
  if (memory.mirror !== mirror) { rememberMeals(plan.meals, since, db); memory.mirror = mirror; }
  return { keeper: "haushalt", stuck: false, people: plan.people, ...split(plan.meals, now.day), dishes, avoid };
}
function mirrorAvoided(avoid: readonly Avoided[], db: DatabaseSync) { if (JSON.stringify(storedAvoided(db)) !== JSON.stringify(avoid)) keepAvoided(avoid, db); }

/**
 * Der Umzug: erst was nicht auf den Tisch kommt, dann die Gerichte, zuletzt die
 * freien Tage. Geht etwas schief, bleibt alles hier, und beim nächsten Laden
 * beginnt er von vorn; die Gegenstelle legt dabei nichts doppelt an.
 */
async function handOver(now: Now, there: { plan: readonly Planned[]; avoid: readonly Avoided[] }, tools: Required<Tools>): Promise<boolean> {
  const { talk, db, memory } = tools, learned = storedAvoided(db), own = ownMeals(now.day, db);
  let avoid = there.avoid;
  if (learned.length > 0) {
    // Was dort schärfer gilt, bleibt scharf.
    const answer = await talk("abneigungen", "PATCH", { dazu: learned.map(({ name, strict }) => ({ name: name.slice(0, MAX_AVOIDED_NAME), weglassbar: !strict && !there.avoid.some((one) => one.strict && sameKey(one.name) === sameKey(name)) })) });
    const merged = answer?.status === 200 ? parseAvoided(answer.body) : null;
    if (!merged) return false;
    avoid = merged;
  }
  const changes = handedOver(there.plan, own, now.day), made = storedDishes(db), dishes = knownDishes([...(memory.dishes?.list ?? []), ...made], own), ids = new Map<string, string | null>();
  const nameOf = (title: string) => dishFor({ title, dish: null }, dishes);
  for (const dish of [...changes.flatMap(({ title }) => (title && title !== "Reste" && !isAway(title) ? [nameOf(title)] : [])), ...made]) {
    if (ids.has(sameKey(dish.title))) continue;
    const id = await recipeFor(dish, memory.dishes?.list ?? [], tools);
    if (id === undefined) return false;
    ids.set(sameKey(dish.title), id);
  }
  if (changes.length > 0) {
    const answer = await talk("essen", "PUT", { tage: changes.slice(0, 14).map((one) => toHouseholdDay({ ...one, dish: (one.title && ids.get(sameKey(nameOf(one.title).title))) ?? null, before: null })) });
    if (answer?.status !== 200) return false;
  }
  keepAvoided(avoid, db); dropOwnPlan(now.day, db); dropDishes(db); saveSetting(KEEPER, "haushalt", db);
  return true;
}

// --- Schreiben ---------------------------------------------------------------

/** Die Kennung im Rezeptbuch. Steht das Gericht dort noch nicht, kommt es hinein. `undefined`: hat nicht geklappt. */
async function recipeFor(dish: Dish, known: readonly Dish[], { talk, memory }: Required<Tools>): Promise<string | undefined> {
  const there = dish.id ?? known.find(({ title }) => sameKey(title) === sameKey(dish.title))?.id;
  if (there) return there;
  const answer = await talk("gerichte", "POST", toRecipe(dish)), made = answer && (answer.status === 200 || answer.status === 201) ? parseDish(answer.body) : null;
  if (!made) return undefined;
  if (memory.dishes) memory.dishes.list = [...memory.dishes.list.filter(({ id }) => id !== made.id), made];
  return made.id!;
}
/** Trägt bei jedem Gericht ein, welches es im Rezeptbuch ist. Ohne Haushalt merkt sich Damon nur Namen, die er noch nicht kennt. */
export async function withDishes(changes: readonly Change[], meals: Meals, given: Tools = {}): Promise<Change[]> {
  const tools = toolsOf(given), dishes = knownDishes(meals.dishes, meals.past), found = new Map<string, string | null>();
  if (meals.stuck) return [...changes];
  for (const { title } of changes) {
    if (title === null || title === "Reste" || isAway(title) || found.has(title)) continue;
    const dish = dishFor({ title, dish: null }, dishes);
    if (meals.keeper === "haushalt") found.set(title, (await recipeFor(dish, meals.dishes, tools)) ?? null);
    else if (dish.own && !meals.dishes.some((one) => sameKey(one.title) === sameKey(dish.title))) keepDish(dish, tools.db);
  }
  return changes.map((one) => (one.title !== null && found.has(one.title) ? { ...one, dish: found.get(one.title)! } : one));
}

export type Written = { ok: true; undo: Change[] } | { ok: false; why: "weg" | "anders" | "haushalt"; days: readonly HouseholdDay[] };
/** Schreibt Tage dorthin, wo der Plan liegt: alle oder keinen. */
export async function writeMeals(changes: readonly Change[], meals: Meals, given: Tools = {}): Promise<Written> {
  const { talk, db } = toolsOf(given), old = (day: string, before: string | null): Change => { const meal = mealAt(meals.plan, day); return { day, title: meal?.title ?? null, dish: meal?.dish ?? null, leftover: meal?.leftover ?? false, double: meal?.double ?? false, note: meal?.note ?? null, before }; };
  if (changes.length === 0) return { ok: true, undo: [] };
  if (meals.stuck) return { ok: false, why: "weg", days: [] };
  if (meals.keeper === "damon") {
    const theirs = changes.filter(({ day }) => mealAt(meals.plan, day)?.from === "haushalt").map(({ day }) => ({ day, meal: mealAt(meals.plan, day) }));
    if (theirs.length > 0) return { ok: false, why: "haushalt", days: theirs };
    changeMeals(changes, db);
    return { ok: true, undo: changes.map(({ day }) => old(day, null)) };
  }
  const answer = await talk("essen", "PUT", { tage: changes.map(toHouseholdDay) });
  if (answer?.status === 409) return { ok: false, why: "anders", days: parseHouseholdDays(answer.body) };
  if (answer?.status !== 200) return { ok: false, why: "weg", days: [] };
  const now = parseHouseholdDays(answer.body);
  return { ok: true, undo: changes.map(({ day }) => old(day, now.find((one) => one.day === day)?.meal?.version ?? null)) };
}

/** Lernt dazu oder vergisst. Zurück kommt die ganze Liste, oder `null`, wenn es nicht ging. */
export async function writeAvoided(add: readonly Avoided[], drop: readonly string[], meals: Meals, given: Tools = {}): Promise<Avoided[] | null> {
  const { talk, db } = toolsOf(given), next = add.reduce((list, { name, strict }) => learn(list, name, strict), drop.reduce((list, name) => unlearn(list, name), [...meals.avoid]));
  if (meals.stuck) return null;
  if (meals.keeper === "damon") { keepAvoided(next, db); return next; }
  // Was wegfällt, unter dem Namen, unter dem es dort steht: „Pilz“ streicht „Pilze“.
  const gone = meals.avoid.filter((one) => !next.some((other) => other.name === one.name)).map(({ name }) => name), fresh = next.filter((one) => !meals.avoid.some((other) => other.name === one.name && other.strict === one.strict));
  if (gone.length === 0 && fresh.length === 0) return next;
  const answer = await talk("abneigungen", "PATCH", { ...(fresh.length > 0 && { dazu: fresh.map(({ name, strict }) => ({ name: name.slice(0, MAX_AVOIDED_NAME), weglassbar: !strict })) }), ...(gone.length > 0 && { weg: gone }) });
  const list = answer?.status === 200 ? parseAvoided(answer.body) : null;
  if (list) mirrorAvoided(list, db);
  return list;
}

/** Eine Zutat dazu oder weg. Zurück kommt das Gericht, wie es jetzt ist. */
export async function writeIngredient(title: string, { name, amount, add }: { name: string; amount: string | null; add: boolean }, meals: Meals, given: Tools = {}): Promise<Dish | null> {
  const tools = toolsOf(given), { talk, db, memory } = tools, dish = dishFor({ title, dish: null }, knownDishes(meals.dishes, meals.past));
  if (meals.stuck) return null;
  if (meals.keeper === "damon") {
    const rest = dish.ingredients.filter((one) => sameKey(one.name) !== sameKey(name)), next: Dish = { ...dish, own: true, ingredients: add ? [...rest, { name, amount, pantry: false, optional: false }] : rest };
    keepDish(next, db);
    return next;
  }
  const id = await recipeFor(dish, meals.dishes, tools);
  if (!id) return null;
  const answer = await talk(`gerichte/${encodeURIComponent(id)}`, "PATCH", add ? { aktion: "zutat-dazu", name, menge: amount } : { aktion: "zutat-weg", name }), next = answer?.status === 200 ? parseDish(answer.body) : null;
  // Gibt es das Rezept nicht mehr, stimmt auch der Rest der Liste nicht.
  if (memory.dishes) memory.dishes = next ? { ...memory.dishes, list: memory.dishes.list.map((one) => (one.id === id ? next : one)) } : null;
  return next;
}

/** Das Foto zu einem Rezept, nur als echtes Bild. Sonst bleibt es beim gezeichneten Gericht. */
export async function loadPhoto(id: string, load: typeof fetchPhoto = fetchPhoto): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
  const bytes = await load(id, MAX_PHOTO), type = bytes && photoType(bytes);
  return bytes && type ? { type, bytes } : null;
}

// --- Das ganze Buch ----------------------------------------------------------

export const skyOf = (hours: readonly Hour[] | null, today: string): Sky[] => Array.from({ length: hours ? PLAN_DAYS : 0 }, (_, index) => addDays(today, index)).flatMap((day): Sky[] => {
  const outlook = outlookFor(hours!, day, "11:00", "21:00");
  return outlook ? [{ day, high: outlook.high, wet: outlook.wet ? (outlook.wet.kind === "schnee" ? "schnee" : "nass") : null }] : [];
});

/** Alles, was man zum Planen braucht. `state` spart das zweite Holen, wenn der Tag schon geladen ist. */
export async function loadBook(now: Now = nowLocal(), state?: { household: Awaited<ReturnType<typeof loadHousehold>>; weather: readonly Hour[] | null }, tools: Tools = {}): Promise<MealBook> {
  const [household, weather] = state ? [state.household, state.weather] : await Promise.all([loadHousehold(), loadWeather()]), home = household.status === "da" ? household.data : null, { db } = toolsOf(tools);
  if (home) rememberArticles([...home.shopping, ...home.cart], now.day, db);
  const meals = await loadMeals(now, home?.meals ?? [], tools);
  const last = new Map(purchases(addDays(now.day, -LOOK_BACK), db).map((one) => [sameKey(one.name), one]));
  return {
    now, ...meals,
    shopping: (home?.shopping ?? []).map(({ name }) => ({ name })), cart: (home?.cart ?? []).map(({ name }) => ({ name })), canShop: home !== null,
    bought: [...last.values()], said: saidStock(db), dismissed: [...dismissedKeys(now.day, db)].filter((key) => key.startsWith("essen:")), sky: skyOf(weather, now.day),
  };
}
/** Der Plan, nachdem `changes` geschrieben sind, ohne ihn noch einmal zu holen. */
export const afterwards = (meals: Meals, changes: readonly Change[]): Planned[] => applied(meals.plan, changes, meals.keeper);
/** Was in den nächsten Tagen gegessen wird, für Tipps, Gespräch und Claude-App. Solange Damon den Plan hält, gehören seine Tage dazu. */
export function mealsShown(shown: readonly Meal[], now: Now, db: DatabaseSync = database()): Meal[] {
  if (byHousehold(db)) return [...shown];
  const own = ownMeals(now.day, db).filter(({ day }) => day < addDays(now.day, PLAN_DAYS) && !shown.some((one) => one.day === day));
  return [...shown, ...own.map(({ day, title, leftover }) => ({ day, title: leftover && title !== "Reste" ? `Reste: ${title}` : title }))].sort((a, b) => a.day.localeCompare(b.day));
}
/** Merkt sich, was der Haushalt heute nennt. So weiss Damon später, was es schon gab, auch wenn die Gegenstelle keinen Rückblick kennt. */
export function noteMeals(shown: readonly Meal[], now: Now, db: DatabaseSync = database()): void {
  if (byHousehold(db)) return;
  const fresh = shownMeals(shown).filter(({ day }) => day >= now.day), old = storedMeals(now.day, "9999-12-31", db).filter(({ from }) => from === "haushalt"), key = (meals: readonly Planned[]) => JSON.stringify(meals.map(({ day, title, leftover }) => [day, title, leftover]));
  if (key(fresh) !== key(old)) rememberMeals(fresh, now.day, db);
}
