import "server-only";

import type { DatabaseSync } from "node:sqlite";

import { database } from "@/lib/db";
import type { Change, Planned, Said } from "@/lib/essen";
import type { Avoided } from "@/lib/essen-geschmack";
import { sameKey, type Dish } from "@/lib/gerichte";

/**
 * Was Damon selbst übers Essen behält. Zwei Arten von Zeilen liegen im Plan:
 * „damon“ ist, was er vorhält, solange der Haushalt noch keinen Plan annimmt,
 * „haushalt“ ist das, was er dort zuletzt gelesen hat. Daran sieht er, was es
 * schon gab, und darauf fällt er zurück, wenn der Haushalt nicht antwortet.
 */

type Row = { day: string; source: "damon" | "haushalt"; title: string; dish: string | null; leftover: number; double: number; note: string | null };
const toMeal = ({ source, leftover, double, ...row }: Row): Planned => ({ ...row, leftover: leftover === 1, double: double === 1, version: null, from: source });
/** Steht an einem Tag beides, gilt der Haushalt. */
export function storedMeals(from: string, until: string, db: DatabaseSync = database()): Planned[] {
  const rows = db.prepare("SELECT day, source, title, dish, leftover, double, note FROM meal WHERE day >= ? AND day <= ? ORDER BY day, source").all(from, until) as Row[];
  return [...new Map(rows.map((row) => [row.day, toMeal(row)])).values()];
}
export const ownMeals = (from: string, db: DatabaseSync = database()): Planned[] =>
  (db.prepare("SELECT day, source, title, dish, leftover, double, note FROM meal WHERE source = 'damon' AND day >= ? ORDER BY day").all(from) as Row[]).map(toMeal);

const INSERT = "INSERT OR REPLACE INTO meal (day, source, title, dish, leftover, double, note) VALUES (?, ?, ?, ?, ?, ?, ?)";
/** Was der Haushalt ab `from` sagt, ersetzt alles, was Damon davon wusste. Davor bleibt es stehen. */
export function rememberMeals(meals: readonly Planned[], from: string, db: DatabaseSync = database()): void {
  db.prepare("DELETE FROM meal WHERE source = 'haushalt' AND day >= ?").run(from);
  const put = db.prepare(INSERT);
  for (const { day, title, dish, leftover, double, note } of meals) if (day >= from) put.run(day, "haushalt", title, dish, Number(leftover), Number(double), note);
}
export function changeMeals(changes: readonly Change[], db: DatabaseSync = database()): void {
  const put = db.prepare(INSERT), drop = db.prepare("DELETE FROM meal WHERE source = 'damon' AND day = ?");
  for (const { day, title, dish, leftover, double, note } of changes) if (title === null) drop.run(day); else put.run(day, "damon", title, dish, Number(leftover), Number(double), note);
}
/** Nach der Übergabe gehört der Plan dem Haushalt. Was war, bleibt zum Zurückschauen. */
export const dropOwnPlan = (today: string, db: DatabaseSync = database()): void => void db.prepare("DELETE FROM meal WHERE source = 'damon' AND day >= ?").run(today);

// --- Der Schrank -------------------------------------------------------------

/** „Hab ich“, „ist alle“ oder ein fertiger Einkauf. Je Sache gilt nur das letzte Wort. */
export function rememberStock(words: readonly Said[], db: DatabaseSync = database()): void {
  const put = db.prepare("INSERT OR REPLACE INTO stock (key, name, day, how) VALUES (?, ?, ?, ?)");
  for (const { name, day, how } of words) if (name.trim()) put.run(sameKey(name), name.trim(), day, how);
}
export const saidStock = (db: DatabaseSync = database()): Said[] => (db.prepare("SELECT name, day, how FROM stock ORDER BY day, name").all() as Said[]).map((row) => ({ ...row }));
/** Ein Haken, der wieder wegkommt: Dann weiss Damon dazu nichts mehr. */
export const forgetStock = (name: string, db: DatabaseSync = database()): void => void db.prepare("DELETE FROM stock WHERE key = ?").run(sameKey(name));

// --- Was nicht auf den Tisch kommt -------------------------------------------

/** Die eigene Liste, oder nach der Übergabe die zuletzt gelesene des Haushalts: Auch ohne Verbindung schlägt Damon nichts davon vor. */
export const storedAvoided = (db: DatabaseSync = database()): Avoided[] => (db.prepare("SELECT name, strict FROM avoided ORDER BY rowid").all() as { name: string; strict: number }[]).map(({ name, strict }) => ({ name, strict: strict === 1 }));
export function keepAvoided(list: readonly Avoided[], db: DatabaseSync = database()): void {
  db.exec("BEGIN");
  try {
    db.exec("DELETE FROM avoided");
    const put = db.prepare("INSERT OR REPLACE INTO avoided (name, strict) VALUES (?, ?)");
    for (const { name, strict } of list) put.run(name, Number(strict));
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}

// --- Eigene Gerichte ---------------------------------------------------------

/** Selbst angelegt oder geändert, solange der Haushalt noch kein Rezeptbuch hat. */
export function storedDishes(db: DatabaseSync = database()): Dish[] {
  return (db.prepare("SELECT data FROM dish ORDER BY key").all() as { data: string }[]).flatMap(({ data }) => { try { return [JSON.parse(data) as Dish]; } catch { return []; } });
}
export const keepDish = (dish: Dish, db: DatabaseSync = database()): void => void db.prepare("INSERT OR REPLACE INTO dish (key, data) VALUES (?, ?)").run(sameKey(dish.title), JSON.stringify(dish));
export const dropDishes = (db: DatabaseSync = database()): void => void db.exec("DELETE FROM dish");
