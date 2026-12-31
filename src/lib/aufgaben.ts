import "server-only";

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { database } from "@/lib/db";
import type { RoutineInput, TaskInput } from "@/lib/eingabe";
import type { ReminderTask } from "@/lib/erinnerung";
import type { PlanItem } from "@/lib/plan";
import { addDays, mondayOf, postponeTime, weekday, type Now } from "@/lib/zeit";

/**
 * Aufgaben und Routinen. Eine Routine legt je Tag eine gewöhnliche Aufgabe an;
 * alles Weitere (abhaken, erinnern, auslassen) kennt nur noch Aufgaben.
 *
 * Die Datenbank kommt als letzter Parameter herein, damit die Tests eine eigene
 * im Speicher benutzen können.
 */

type TaskRow = {
  id: string;
  title: string;
  day: string | null;
  time: string | null;
  routine_id: string | null;
  reminded: number;
};

const COLUMNS = "id, title, day, time, routine_id, reminded";
const OPEN = "done_day IS NULL AND dropped = 0";

const toItem = (row: TaskRow): PlanItem => ({
  id: row.id,
  source: "damon",
  title: row.title,
  day: row.day,
  time: row.time,
  routine: row.routine_id !== null,
});

/**
 * Legt die Routinen für heute an. Nicht Geschafftes von früher verfällt: Der
 * Morgensport von gestern ist heute keine Schuld, sondern der von heute.
 */
export function ensureRoutines(today: string, db: DatabaseSync = database()): void {
  db.prepare(
    `UPDATE task SET dropped = 1 WHERE routine_id IS NOT NULL AND day < ? AND ${OPEN}`
  ).run(today);

  const routines = db
    .prepare("SELECT id, title, time FROM routine WHERE active = 1 AND instr(days, ?) > 0")
    .all(String(weekday(today))) as { id: string; title: string; time: string | null }[];
  const insert = db.prepare(
    "INSERT OR IGNORE INTO task (id, title, day, time, routine_id) VALUES (?, ?, ?, ?, ?)"
  );
  for (const routine of routines) {
    insert.run(randomUUID(), routine.title, today, routine.time, routine.id);
  }
}

/** Heute Fälliges und Liegengebliebenes. */
export function openTasks(today: string, db: DatabaseSync = database()): PlanItem[] {
  const rows = db.prepare(`SELECT ${COLUMNS} FROM task WHERE ${OPEN} AND day <= ?`).all(today);
  return (rows as TaskRow[]).map(toItem);
}

/** Was später kommt, dazu alles ohne Tag. */
export function upcomingTasks(today: string, db: DatabaseSync = database()): PlanItem[] {
  const rows = db
    .prepare(
      `SELECT ${COLUMNS} FROM task WHERE ${OPEN} AND (day > ? OR day IS NULL)
       ORDER BY day IS NULL, day, time IS NULL, time, title LIMIT 50`
    )
    .all(today);
  return (rows as TaskRow[]).map(toItem);
}

export function doneTasks(today: string, db: DatabaseSync = database()): PlanItem[] {
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM task WHERE done_day = ? ORDER BY time IS NULL, time, title`)
    .all(today);
  return (rows as TaskRow[]).map(toItem);
}

export function reminderTasks(today: string, db: DatabaseSync = database()): ReminderTask[] {
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM task WHERE ${OPEN} AND day = ? AND time IS NOT NULL ORDER BY time`)
    .all(today) as TaskRow[];
  return rows.map(({ id, title, day, time, reminded }) => ({ id, title, day, time, reminded }));
}

export function markReminded(id: string, stage: number, db: DatabaseSync = database()): void {
  db.prepare("UPDATE task SET reminded = ? WHERE id = ?").run(stage, id);
}

export function createTask(input: TaskInput, db: DatabaseSync = database()): string {
  const id = randomUUID();
  db.prepare("INSERT INTO task (id, title, day, time) VALUES (?, ?, ?, ?)").run(
    id,
    input.title,
    input.day,
    input.time
  );
  return id;
}

/** Ändern setzt die Hinweise zurück: Wer eine Uhrzeit verschiebt, will neu erinnert werden. */
export function updateTask(id: string, input: TaskInput, db: DatabaseSync = database()): void {
  db.prepare(
    `UPDATE task SET title = ?, day = ?, time = ?, reminded = 0
     WHERE id = ? AND routine_id IS NULL AND ${OPEN}`
  ).run(input.title, input.day, input.time, id);
}

export function completeTask(id: string, today: string, db: DatabaseSync = database()): void {
  db.prepare(`UPDATE task SET done_day = ? WHERE id = ? AND ${OPEN}`).run(today, id);
}

export function reopenTask(id: string, today: string, db: DatabaseSync = database()): void {
  db.prepare("UPDATE task SET done_day = NULL WHERE id = ? AND done_day = ?").run(id, today);
}

export function dropTask(id: string, db: DatabaseSync = database()): void {
  db.prepare(`UPDATE task SET dropped = 1 WHERE id = ? AND ${OPEN}`).run(id);
}

export function postponeTask(id: string, now: Now, minutes: number, db: DatabaseSync = database()): void {
  const row = db.prepare(`SELECT day, time FROM task WHERE id = ? AND ${OPEN}`).get(id) as
    | { day: string | null; time: string | null }
    | undefined;
  if (!row) return;
  // Die alte Uhrzeit zählt nur, wenn sie heute gilt.
  const time = postponeTime(row.day === now.day ? row.time : null, now.time, minutes);
  db.prepare("UPDATE task SET day = ?, time = ?, reminded = 0 WHERE id = ?").run(now.day, time, id);
}

/** Auf einen anderen Tag. Routinen nicht: Die haben dort schon ihren eigenen Eintrag. */
export function moveTask(id: string, day: string, db: DatabaseSync = database()): void {
  db.prepare(
    `UPDATE task SET day = ?, reminded = 0 WHERE id = ? AND routine_id IS NULL AND ${OPEN}`
  ).run(day, id);
}

// --- Routinen ----------------------------------------------------------------

export type Routine = { id: string; title: string; time: string | null; days: string };

export function listRoutines(db: DatabaseSync = database()): Routine[] {
  const rows = db
    .prepare(
      "SELECT id, title, time, days FROM routine WHERE active = 1 ORDER BY time IS NULL, time, title"
    )
    .all() as Routine[];
  // Zeilen aus SQLite haben keinen Prototyp; React nimmt nur gewöhnliche Objekte an.
  return rows.map((row) => ({ ...row }));
}

export function createRoutine(input: RoutineInput, today: string, db: DatabaseSync = database()): void {
  db.prepare("INSERT INTO routine (id, title, time, days) VALUES (?, ?, ?, ?)").run(
    randomUUID(),
    input.title,
    input.time,
    input.days
  );
  ensureRoutines(today, db);
}

/** Beendet die Routine. Geschafftes bleibt stehen, nur Offenes verschwindet. */
export function endRoutine(id: string, db: DatabaseSync = database()): void {
  db.prepare("UPDATE routine SET active = 0 WHERE id = ?").run(id);
  db.prepare(`UPDATE task SET dropped = 1 WHERE routine_id = ? AND ${OPEN}`).run(id);
}

export type WeekDot = "geschafft" | "offen" | "frei";

/** Je Routine die laufende Woche, Montag bis Sonntag. */
export function routineWeek(
  today: string,
  db: DatabaseSync = database()
): { routine: Routine; dots: WeekDot[] }[] {
  const monday = mondayOf(today);
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const done = db
    .prepare(
      "SELECT routine_id, day FROM task WHERE routine_id IS NOT NULL AND done_day IS NOT NULL AND day BETWEEN ? AND ?"
    )
    .all(days[0], days[6]) as { routine_id: string; day: string }[];
  const key = new Set(done.map((row) => `${row.routine_id} ${row.day}`));

  return listRoutines(db).map((routine) => ({
    routine,
    dots: days.map((day): WeekDot => {
      if (key.has(`${routine.id} ${day}`)) return "geschafft";
      return routine.days.includes(String(weekday(day))) ? "offen" : "frei";
    }),
  }));
}

// --- Tagesabschluss und Tagesmeldungen ---------------------------------------

export function isClosed(day: string, db: DatabaseSync = database()): boolean {
  return db.prepare("SELECT 1 FROM closed_day WHERE day = ?").get(day) !== undefined;
}

export function setClosed(day: string, closed: boolean, db: DatabaseSync = database()): void {
  db.prepare(
    closed ? "INSERT OR IGNORE INTO closed_day (day) VALUES (?)" : "DELETE FROM closed_day WHERE day = ?"
  ).run(day);
}

export function noticeSent(kind: string, day: string, db: DatabaseSync = database()): boolean {
  return db.prepare("SELECT 1 FROM notice WHERE kind = ? AND day = ?").get(kind, day) !== undefined;
}

export function markNotice(kind: string, day: string, db: DatabaseSync = database()): void {
  db.prepare("INSERT OR IGNORE INTO notice (kind, day) VALUES (?, ?)").run(kind, day);
}
