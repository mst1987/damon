import "server-only";

import type { DatabaseSync } from "node:sqlite";

import { saveSetting, setting } from "@/lib/aufgaben";
import { NO_NOTES, parseSteps, parseTimes, parseUsual, parseWorkCall, type Note, type NoteKind, type WorkBook } from "@/lib/arbeit-daten";
import { carry, tidy } from "@/lib/arbeit-schritte";
import type { Leave } from "@/lib/arbeitstag";
import { database } from "@/lib/db";
import { storedMeals } from "@/lib/essen-ablage";
import { addDays, nowLocal, type Now } from "@/lib/zeit";

/**
 * Das Arbeitszimmer in der Datenbank. Gerechnet wird in `arbeit-schritte.ts`,
 * hier wird nur gelesen und geschrieben.
 *
 * Mit Absicht nicht Teil von `loadToday()`: Davon leben das Gespräch, die Ideen
 * und die Claude-App, und Stichworte von der Arbeit gehen nie dorthin. Ein Test
 * hält das fest.
 */
const TIMES = "arbeit-zeiten", USUAL = "arbeit-claude";

function read(now: Now, db: DatabaseSync): WorkBook {
  const leave = db.prepare("SELECT first_day AS 'from', last_day AS 'to', part, kind FROM work_leave ORDER BY first_day").all() as Leave[];
  const days = db.prepare("SELECT day, steps, away FROM work_day WHERE day >= ? ORDER BY day").all(now.day) as { day: string; steps: string; away: number }[];
  const notes = (db.prepare("SELECT kind, day, time, text FROM work_note").all() as (Note & { kind: NoteKind })[]).map(({ kind, day, time, text }) => [kind, { day, time, text }] as const);
  return {
    now, times: parseTimes(setting(TIMES, db)), leave: leave.map((one) => ({ ...one })),
    steps: parseSteps(days.find(({ day }) => day === now.day)?.steps ?? "[]"), away: days.filter(({ away }) => away === 1).map(({ day }) => day),
    notes: { ...NO_NOTES, ...Object.fromEntries(notes) }, usual: parseUsual(setting(USUAL, db)),
    meals: storedMeals(now.day, addDays(now.day, 1), db).map(({ day, title, leftover }) => ({ day, title, leftover })),
  };
}

/** Schreibt, was sich geändert hat. */
function write(before: WorkBook, after: WorkBook, db: DatabaseSync): void {
  const { now, times, leave, steps, away, notes, usual } = after;
  if (before.times !== times && times) saveSetting(TIMES, JSON.stringify(times), db);
  if (before.usual !== usual) saveSetting(USUAL, JSON.stringify(usual), db);
  if (before.leave !== leave) {
    db.exec("DELETE FROM work_leave");
    for (const { from, to, part, kind } of leave) db.prepare("INSERT INTO work_leave (first_day, last_day, part, kind) VALUES (?, ?, ?, ?)").run(from, to, part, kind);
  }
  if (before.steps !== steps || before.away !== away) {
    // Was gestern geschah, braucht niemand mehr, auch die Stichworte nicht.
    db.exec("DELETE FROM work_day");
    for (const day of new Set([now.day, ...away])) db.prepare("INSERT INTO work_day (day, steps, away) VALUES (?, ?, ?)").run(day, JSON.stringify(day === now.day ? steps : []), away.includes(day) ? 1 : 0);
  }
  if (before.notes !== notes) for (const [kind, note] of Object.entries(notes)) {
    if (!note) db.prepare("DELETE FROM work_note WHERE kind = ?").run(kind);
    else db.prepare("INSERT OR REPLACE INTO work_note (kind, day, time, text) VALUES (?, ?, ?, ?)").run(kind, note.day, note.time, note.text);
  }
}
function inOne<T>(db: DatabaseSync, run: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try { const result = run(); db.exec("COMMIT"); return result; } catch (error) { db.exec("ROLLBACK"); throw error; }
}

/** Der Stand, aufgeräumt: Was nicht länger liegen bleiben soll, ist danach auch in der Datenbank weg. Der Wecker ruft das jede Minute. */
export function loadWork(now: Now = nowLocal(), db: DatabaseSync = database()): WorkBook {
  const before = read(now, db), after = tidy(before), old = db.prepare("SELECT 1 FROM work_day WHERE day < ? LIMIT 1").get(now.day) !== undefined;
  if (after !== before) inOne(db, () => write(before, after, db));
  if (old) db.prepare("DELETE FROM work_day WHERE day < ?").run(now.day);
  return after;
}

export type WorkSaid = { ok: boolean; text: string; /** Lässt sich mit „undo“ zurücknehmen. */ undo?: boolean; book: WorkBook };
/** Führt einen Aufruf aus dem Browser aus, nachdem er geprüft ist. */
export function doWork(value: unknown, now: Now = nowLocal(), db: DatabaseSync = database()): WorkSaid {
  const call = parseWorkCall(value), before = loadWork(now, db);
  if (!call) return { ok: false, text: "Das habe ich nicht verstanden.", book: before };
  const said = carry(before, call);
  if (!said.ok) return { ...said, book: before };
  inOne(db, () => write(before, said.book, db));
  return { ok: true, text: said.text, ...(said.undo && { undo: true }), book: said.book };
}
