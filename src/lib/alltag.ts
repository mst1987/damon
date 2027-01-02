import "server-only";

import type { DatabaseSync } from "node:sqlite";

import { isArea, type Area } from "@/lib/bereich";
import { database } from "@/lib/db";
import type { Article } from "@/lib/haushalt-daten";
import { parseIdeaAction, type IdeaAction } from "@/lib/ideen-regeln";
import { addDays } from "@/lib/zeit";

/**
 * Was Damon über den Alltag weiss: was gekauft, geschafft und vorgeschlagen
 * wurde. Er zählt nur mit; Schlüsse daraus ziehen `gewohnheit.ts` und `ideen.ts`.
 */

// --- Einkäufe ----------------------------------------------------------------

export type Purchase = { name: string; amount: string | null; day: string };

/** Merkt sich jeden Artikel beim ersten Sehen. Die Kennung sorgt dafür, dass er nur einmal zählt. */
export function rememberArticles(articles: readonly Article[], today: string, db: DatabaseSync = database()): void {
  const insert = db.prepare("INSERT OR IGNORE INTO purchase (id, name, amount, day) VALUES (?, ?, ?, ?)");
  for (const { id, name, amount } of articles) if (id) insert.run(id, name, amount, today);
}

export function purchases(since: string, db: DatabaseSync = database()): Purchase[] {
  const rows = db.prepare("SELECT name, amount, day FROM purchase WHERE day >= ? ORDER BY day").all(since) as Purchase[];
  return rows.map((row) => ({ ...row }));
}

// --- Geschafftes -------------------------------------------------------------

export function finishedSince(since: string, db: DatabaseSync = database()): { day: string; title: string; routine: boolean; area?: Area }[] {
  const rows = db
    .prepare(
      `SELECT done_day AS day, title, routine_id IS NOT NULL AS routine, coalesce(area, (SELECT routine.area FROM routine WHERE routine.id = task.routine_id)) AS area
       FROM task WHERE done_day >= ? ORDER BY done_day LIMIT 400`
    )
    .all(since) as { day: string; title: string; routine: number; area: string | null }[];
  return rows.map(({ area, ...row }) => ({ ...row, routine: row.routine === 1, ...(isArea(area) && { area }) }));
}

// --- Ideen -------------------------------------------------------------------

export type Idea = { id: number; text: string; reason: string; action: IdeaAction };
export type IdeaState = "offen" | "ja" | "nein";

const toIdea = (row: { id: number; text: string; reason: string; action: string }): Idea[] => {
  const action = parseIdeaAction(JSON.parse(row.action));
  return action ? [{ id: row.id, text: row.text, reason: row.reason, action }] : [];
};

export function saveIdeas(ideas: readonly Omit<Idea, "id">[], day: string, db: DatabaseSync = database()): void {
  // Neue Ideen lösen die alten ab; ein Stapel von gestern hilft niemandem.
  db.prepare("UPDATE idea SET state = 'alt' WHERE state = 'offen'").run();
  const insert = db.prepare("INSERT INTO idea (day, text, reason, action) VALUES (?, ?, ?, ?)");
  for (const { text, reason, action } of ideas) insert.run(day, text, reason, JSON.stringify(action));
}

export function openIdeas(day: string, db: DatabaseSync = database()): Idea[] {
  const rows = db.prepare("SELECT id, text, reason, action FROM idea WHERE day = ? AND state = 'offen' ORDER BY id").all(day);
  return (rows as Parameters<typeof toIdea>[0][]).flatMap(toIdea);
}

export function ideaById(id: number, db: DatabaseSync = database()): Idea | null {
  const row = db.prepare("SELECT id, text, reason, action FROM idea WHERE id = ? AND state = 'offen'").get(id);
  return row ? (toIdea(row as Parameters<typeof toIdea>[0])[0] ?? null) : null;
}

export function settleIdea(id: number, state: IdeaState, db: DatabaseSync = database()): void {
  db.prepare("UPDATE idea SET state = ? WHERE id = ?").run(state, id);
}

/** Wie frühere Ideen ankamen. Daraus lernt die nächste Runde. */
export function ideaAnswers(today: string, db: DatabaseSync = database()): { text: string; state: string }[] {
  const rows = db
    .prepare("SELECT text, state FROM idea WHERE day >= ? AND state IN ('ja', 'nein') ORDER BY id DESC LIMIT 30")
    .all(addDays(today, -60)) as { text: string; state: string }[];
  return rows.map((row) => ({ ...row }));
}
