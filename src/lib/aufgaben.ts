import "server-only";

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { database } from "@/lib/db";
import type { RoutineInput, TaskInput } from "@/lib/eingabe";
import type { ReminderTask } from "@/lib/erinnerung";
import type { PlanItem } from "@/lib/plan";
import { addDays, mondayOf, postponeTime, weekday, type Now } from "@/lib/zeit";
import { parseReceipts, type Receipt } from "@/lib/zurueck";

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

/** Eine Aufgabe im Kalender. `doneDay` ist der Tag, an dem sie geschafft wurde. */
export type DatedTask = PlanItem & { doneDay: string | null };

/** Alles zwischen zwei Tagen, samt Geschafftem. Geschafftes gehört zu dem Tag, an dem es geschafft wurde. */
export function tasksBetween(from: string, to: string, db: DatabaseSync = database()): DatedTask[] {
  const rows = db
    .prepare(
      `SELECT ${COLUMNS}, done_day FROM task WHERE dropped = 0 AND coalesce(done_day, day) BETWEEN ? AND ?
       ORDER BY coalesce(done_day, day), time IS NULL, time, title`
    )
    .all(from, to) as (TaskRow & { done_day: string | null })[];
  return rows.map((row) => ({ ...toItem(row), doneDay: row.done_day }));
}

export function reminderTasks(today: string, db: DatabaseSync = database()): ReminderTask[] {
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM task WHERE ${OPEN} AND day = ? AND time IS NOT NULL ORDER BY time`)
    .all(today) as TaskRow[];
  return rows.map(({ id, title, day, time, reminded }) => ({ id, source: "damon", title, day, time, reminded }));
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

export function taskById(id: string, db: DatabaseSync = database()): PlanItem | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM task WHERE id = ?`).get(id) as TaskRow | undefined;
  return row ? toItem(row) : null;
}

/** Stellt eine Aufgabe so wieder her, wie sie vor dem letzten Schritt war: offen, mit altem Termin. */
export function restoreTask(id: string, input: TaskInput, db: DatabaseSync = database()): void {
  db.prepare(
    "UPDATE task SET title = ?, day = ?, time = ?, done_day = NULL, dropped = 0, reminded = 0 WHERE id = ?"
  ).run(input.title, input.day, input.time, id);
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

/** Gibt einer Aufgabe heute eine Uhrzeit, auch wenn sie von früher liegt. */
export function scheduleTask(id: string, now: Now, time: string, db: DatabaseSync = database()): void {
  db.prepare(`UPDATE task SET day = ?, time = ?, reminded = 0 WHERE id = ? AND ${OPEN}`).run(
    now.day,
    time,
    id
  );
}

/** Von Hand Eingetragenes, das in den letzten vier Wochen an mindestens drei Tagen geschafft wurde. */
export function repeatedTasks(
  today: string,
  db: DatabaseSync = database()
): { title: string; days: string[] }[] {
  const rows = db
    .prepare(
      `SELECT min(title) AS title, group_concat(DISTINCT done_day) AS days FROM task
       WHERE routine_id IS NULL AND done_day > ?
         AND lower(title) NOT IN (SELECT lower(title) FROM routine)
       GROUP BY lower(title) HAVING count(DISTINCT done_day) >= 3 ORDER BY title`
    )
    .all(addDays(today, -28)) as { title: string; days: string }[];
  return rows.map((row) => ({ title: row.title, days: row.days.split(",") }));
}

// --- Haushalt ----------------------------------------------------------------

export type HouseholdMark = { time: string | null; reminded: number };

export function householdMarks(day: string, db: DatabaseSync = database()): Map<string, HouseholdMark> {
  const rows = db
    .prepare("SELECT id, time, reminded FROM household_mark WHERE day = ?")
    .all(day) as (HouseholdMark & { id: string })[];
  return new Map(rows.map(({ id, time, reminded }) => [id, { time, reminded }]));
}

/** Damons eigene Uhrzeit für heute. Im Haushaltshilfer ändert sich dadurch nichts. */
export function scheduleHousehold(id: string, day: string, time: string | null, db: DatabaseSync = database()): void {
  db.prepare(
    `INSERT INTO household_mark (id, day, time) VALUES (?, ?, ?)
     ON CONFLICT (id, day) DO UPDATE SET time = excluded.time, reminded = 0`
  ).run(id, day, time);
}

export function markHouseholdReminded(id: string, day: string, stage: number, db: DatabaseSync = database()): void {
  db.prepare(
    `INSERT INTO household_mark (id, day, reminded) VALUES (?, ?, ?)
     ON CONFLICT (id, day) DO UPDATE SET reminded = excluded.reminded`
  ).run(id, day, stage);
}

// --- Vorschläge --------------------------------------------------------------

export function dismissedKeys(today: string, db: DatabaseSync = database()): Set<string> {
  const rows = db.prepare("SELECT key FROM dismissed WHERE until >= ?").all(today) as { key: string }[];
  return new Set(rows.map((row) => row.key));
}

export function dismiss(key: string, until: string, db: DatabaseSync = database()): void {
  db.prepare("INSERT OR REPLACE INTO dismissed (key, until) VALUES (?, ?)").run(key, until);
}

export function setting(name: string, db: DatabaseSync = database()): string | null {
  const row = db.prepare("SELECT value FROM setting WHERE name = ?").get(name) as { value: string } | undefined;
  return row?.value ?? null;
}

export function saveSetting(name: string, value: string, db: DatabaseSync = database()): void {
  db.prepare("INSERT OR REPLACE INTO setting (name, value) VALUES (?, ?)").run(name, value);
}

// --- Gespräch ----------------------------------------------------------------

export type ChatMessage = { id: number; role: "user" | "assistant"; text: string; receipts: Receipt[] };

/** Die letzten Nachrichten, älteste zuerst. */
export function chatMessages(limit: number, db: DatabaseSync = database()): ChatMessage[] {
  const rows = db.prepare("SELECT id, role, text, receipts FROM chat ORDER BY id DESC LIMIT ?").all(limit) as (Omit<
    ChatMessage,
    "receipts"
  > & { receipts: string | null })[];
  return rows.map((row) => ({ ...row, receipts: parseReceipts(row.receipts) })).reverse();
}

export function addChatMessage(
  role: ChatMessage["role"],
  text: string,
  day: string,
  receipts: readonly Receipt[] = [],
  db: DatabaseSync = database()
): void {
  db.prepare("INSERT INTO chat (day, role, text, receipts) VALUES (?, ?, ?, ?)").run(
    day,
    role,
    text,
    receipts.length > 0 ? JSON.stringify(receipts) : null
  );
}

/** Vermerkt, dass eine Quittung zurückgenommen ist, und gibt sie zurück – einmal, nicht zweimal. */
export function takeReceipt(messageId: number, index: number, db: DatabaseSync = database()): Receipt | null {
  const row = db.prepare("SELECT receipts FROM chat WHERE id = ?").get(messageId) as { receipts: string | null } | undefined;
  const receipts = parseReceipts(row?.receipts ?? null);
  const receipt = receipts[index];
  if (!receipt?.undo || receipt.undone) return null;
  receipts[index] = { ...receipt, undone: true };
  db.prepare("UPDATE chat SET receipts = ? WHERE id = ?").run(JSON.stringify(receipts), messageId);
  return receipt;
}

export function clearChat(db: DatabaseSync = database()): void {
  db.exec("DELETE FROM chat");
}

/** Zählt mit, was Geld kostet, und sagt, ob heute noch etwas frei ist. */
export function takeTurn(kind: "chat" | "ideen", day: string, limit: number, db: DatabaseSync = database()): boolean {
  const name = `${kind}-zaehler`;
  const [countedDay, count] = (setting(name, db) ?? "").split(" ");
  const used = countedDay === day ? Number(count) : 0;
  if (used >= limit) return false;
  saveSetting(name, `${day} ${used + 1}`, db);
  return true;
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

export function createRoutine(input: RoutineInput, today: string, db: DatabaseSync = database()): string {
  const id = randomUUID();
  db.prepare("INSERT INTO routine (id, title, time, days) VALUES (?, ?, ?, ?)").run(id, input.title, input.time, input.days);
  ensureRoutines(today, db);
  return id;
}

/** Nimmt das Beenden zurück. Der Eintrag von heute kommt dabei wieder, er war nur gestrichen. */
export function resumeRoutine(id: string, today: string, db: DatabaseSync = database()): void {
  db.prepare("UPDATE routine SET active = 1 WHERE id = ?").run(id);
  db.prepare("UPDATE task SET dropped = 0 WHERE routine_id = ? AND day = ? AND done_day IS NULL").run(id, today);
  ensureRoutines(today, db);
}

/** Beendet die Routine. Geschafftes bleibt stehen, nur Offenes verschwindet. */
export function endRoutine(id: string, db: DatabaseSync = database()): void {
  db.prepare("UPDATE routine SET active = 0 WHERE id = ?").run(id);
  db.prepare(`UPDATE task SET dropped = 1 WHERE routine_id = ? AND ${OPEN}`).run(id);
}

/** Der Eintrag jeder Routine an einem Tag. Was ausgelassen wurde, fehlt. */
export function routineEntries(day: string, db: DatabaseSync = database()): Map<string, { id: string; done: boolean }> {
  const rows = db
    .prepare("SELECT routine_id, id, done_day IS NOT NULL AS done FROM task WHERE routine_id IS NOT NULL AND day = ? AND dropped = 0")
    .all(day) as { routine_id: string; id: string; done: number }[];
  return new Map(rows.map((row) => [row.routine_id, { id: row.id, done: row.done === 1 }]));
}

export type RoutineDay = { day: string; done: number; due: number };

/** Je Tag, wie viele Routinen fällig waren und wie viele davon geschafft wurden. Der älteste Tag zuerst. */
export function routineDays(from: string, to: string, db: DatabaseSync = database()): RoutineDay[] {
  const rows = db
    .prepare(
      `SELECT day, count(done_day) AS done, count(*) AS due FROM task
       WHERE routine_id IS NOT NULL AND day BETWEEN ? AND ? GROUP BY day ORDER BY day`
    )
    .all(from, to) as RoutineDay[];
  return rows.map((row) => ({ ...row }));
}

export type WeekDot = "geschafft" | "offen" | "frei";

/** Wie verlässlich eine Routine läuft: geschafft und fällig in den letzten vier Wochen, ohne heute. */
export function routineRate(today: string, db: DatabaseSync = database()): Map<string, { done: number; due: number }> {
  const rows = db
    .prepare(
      `SELECT routine_id AS id, count(done_day) AS done, count(*) AS due FROM task
       WHERE routine_id IS NOT NULL AND day >= ? AND day < ? GROUP BY routine_id`
    )
    .all(addDays(today, -28), today) as { id: string; done: number; due: number }[];
  return new Map(rows.map(({ id, done, due }) => [id, { done, due }]));
}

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
