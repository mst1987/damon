import "server-only";

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

/**
 * Die Datenbank: das SQLite, das Node selbst mitbringt. Kein ORM, keine
 * Engine zum Nachladen, nichts zu übersetzen – auf dem kleinen Server zählt das.
 *
 * Schema-Änderungen kommen als neuer Eintrag **ans Ende** von `MIGRATIONS`;
 * bestehende bleiben unangetastet. Der Stand steht in `PRAGMA user_version`.
 */
const MIGRATIONS = [
  `
  CREATE TABLE routine (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    time TEXT,
    days TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE task (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    day TEXT,
    time TEXT,
    routine_id TEXT REFERENCES routine(id),
    done_day TEXT,
    dropped INTEGER NOT NULL DEFAULT 0,
    reminded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (routine_id, day)
  );
  CREATE INDEX task_open ON task (done_day, dropped, day);
  CREATE TABLE closed_day (day TEXT PRIMARY KEY);
  CREATE TABLE notice (kind TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (kind, day));
  CREATE TABLE push_subscription (
    endpoint TEXT PRIMARY KEY,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  `,
  `
  -- Was Damon sich zu Haushaltsaufgaben merkt. Die Aufgaben selbst bleiben dort.
  CREATE TABLE household_mark (
    id TEXT NOT NULL,
    day TEXT NOT NULL,
    time TEXT,
    reminded INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (id, day)
  );
  CREATE TABLE dismissed (key TEXT PRIMARY KEY, until TEXT NOT NULL);
  CREATE TABLE setting (name TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE chat (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    role TEXT NOT NULL,
    text TEXT NOT NULL
  );
  `,
  `
  -- Was Damon in einer Antwort getan hat, als JSON (zurueck.ts).
  ALTER TABLE chat ADD COLUMN receipts TEXT;
  -- Jeder Artikel, der je auf der Liste stand, einmal. Daraus lernt er, was wann fehlt.
  CREATE TABLE purchase (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    amount TEXT,
    day TEXT NOT NULL
  );
  CREATE TABLE idea (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    text TEXT NOT NULL,
    reason TEXT NOT NULL,
    action TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'offen'
  );
  -- Zugang für die Claude-App. Von Schlüsseln liegt hier nur der Fingerabdruck.
  CREATE TABLE access_client (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    redirects TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE access_grant (
    token TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    client_id TEXT NOT NULL REFERENCES access_client(id) ON DELETE CASCADE,
    family TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '{}',
    used INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX access_family ON access_grant (family);
  `,
];

export function openDatabase(path: string): DatabaseSync {
  // Über `getBuiltinModule`, weil Bundler "node:sqlite" teils nicht kennen.
  const { DatabaseSync: Database } = process.getBuiltinModule("node:sqlite");
  const db = new Database(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");

  const { user_version: version } = db.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };
  for (let index = version; index < MIGRATIONS.length; index += 1) {
    db.exec(`BEGIN; ${MIGRATIONS[index]} PRAGMA user_version = ${index + 1}; COMMIT;`);
  }
  return db;
}

const shared = globalThis as unknown as { damonDb?: DatabaseSync };

/** Erst beim ersten Zugriff öffnen: Der Build lädt dieses Modul ohne Datenbank. */
export function database(): DatabaseSync {
  if (!shared.damonDb) {
    const folder = process.env.DATEN_ORDNER || "./daten";
    mkdirSync(folder, { recursive: true });
    shared.damonDb = openDatabase(join(folder, "damon.db"));
  }
  return shared.damonDb;
}
