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
  `
  -- Die Post (post*.ts). Das Passwort liegt nur verschlüsselt hier (post-schluessel.ts).
  CREATE TABLE mailbox (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    address TEXT NOT NULL UNIQUE,
    secret TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'neu',
    failures INTEGER NOT NULL DEFAULT 0,
    next_at INTEGER NOT NULL DEFAULT 0,
    checked_at INTEGER,
    validity TEXT,
    contacts_day TEXT
  );
  -- Von einer Mail nur das Nötige: Kopf, Auszug und was Damon erkannt hat. Der ganze Text bleibt im Postfach.
  CREATE TABLE mail (
    id TEXT PRIMARY KEY,
    mailbox_id TEXT NOT NULL REFERENCES mailbox(id) ON DELETE CASCADE,
    place TEXT NOT NULL,
    uid INTEGER,
    message_id TEXT,
    refs TEXT,
    from_name TEXT NOT NULL,
    from_address TEXT NOT NULL,
    reply_to TEXT,
    subject TEXT NOT NULL,
    day TEXT NOT NULL,
    time TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    facts TEXT NOT NULL,
    shield TEXT,
    folder TEXT NOT NULL,
    reason TEXT NOT NULL,
    by_hand INTEGER NOT NULL DEFAULT 0,
    seen INTEGER NOT NULL DEFAULT 0,
    answered INTEGER NOT NULL DEFAULT 0,
    until TEXT,
    state TEXT NOT NULL DEFAULT 'da',
    settled_day TEXT,
    draft TEXT,
    task_id TEXT
  );
  CREATE UNIQUE INDEX mail_spot ON mail (mailbox_id, place, uid);
  CREATE INDEX mail_sender ON mail (from_address);
  -- Wohin der Nutzer selbst schon geschrieben hat.
  CREATE TABLE mail_contact (
    mailbox_id TEXT NOT NULL REFERENCES mailbox(id) ON DELETE CASCADE,
    address TEXT NOT NULL,
    PRIMARY KEY (mailbox_id, address)
  );
  -- Was Damon aus Korrekturen gelernt hat. Vergessenes bleibt kurz liegen, damit es sich zurücknehmen lässt.
  CREATE TABLE mail_rule (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    kind TEXT NOT NULL,
    folder TEXT,
    count INTEGER NOT NULL DEFAULT 1,
    active INTEGER NOT NULL DEFAULT 1,
    day TEXT NOT NULL
  );
  CREATE INDEX mail_rule_sender ON mail_rule (sender, kind);
  -- Was nach „Abschicken“ kurz wartet. Nach dem Versand bleibt vom Text nichts stehen.
  CREATE TABLE mail_out (
    id TEXT PRIMARY KEY,
    mail_id TEXT NOT NULL REFERENCES mail(id) ON DELETE CASCADE,
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL,
    text TEXT NOT NULL,
    message_id TEXT NOT NULL,
    send_at INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'wartet'
  );
  `,
  // Der Essensplan, was im Schrank ist, was nicht auf den Tisch kommt und selbst angelegte Gerichte.
  `
  -- „damon“: was er selbst vorhält. „haushalt“: was er dort zuletzt gelesen hat.
  CREATE TABLE meal (
    day TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('damon', 'haushalt')),
    title TEXT NOT NULL,
    dish TEXT,
    leftover INTEGER NOT NULL DEFAULT 0,
    double INTEGER NOT NULL DEFAULT 0,
    note TEXT,
    PRIMARY KEY (day, source)
  );
  CREATE TABLE stock (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    day TEXT NOT NULL,
    how TEXT NOT NULL CHECK (how IN ('abgehakt', 'gekauft', 'alle'))
  );
  CREATE TABLE avoided (name TEXT PRIMARY KEY COLLATE NOCASE, strict INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE dish (key TEXT PRIMARY KEY, data TEXT NOT NULL);
  `,
  // Die Tickets zu den eigenen Projekten (tickets.ts).
  `
  CREATE TABLE ticket (
    id TEXT PRIMARY KEY,
    project TEXT,
    title TEXT NOT NULL,
    what TEXT NOT NULL,
    done TEXT NOT NULL,
    size TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'entwurf',
    since TEXT NOT NULL,
    question TEXT,
    choices TEXT NOT NULL DEFAULT '[]',
    reason TEXT,
    link TEXT,
    until TEXT,
    -- Hieß das OK auch „online stellen“? Und welches Ticket dieses hier rückgängig macht.
    live INTEGER NOT NULL DEFAULT 0,
    undoes TEXT,
    dropped INTEGER NOT NULL DEFAULT 0,
    -- Was noch hinausgeht: Art, Text, wann, und wer es sich gerade genommen hat.
    letter TEXT,
    letter_text TEXT,
    send_at INTEGER NOT NULL DEFAULT 0,
    held_until INTEGER,
    -- Welcher Bote es hat, und woran er es draußen wiedererkennt.
    carrier TEXT,
    ref TEXT
  );
  CREATE INDEX ticket_state ON ticket (dropped, state);
  `,
  // Wozu etwas gehört (bereich.ts). Leer heißt: aus dem Titel vermutet.
  `
  ALTER TABLE task ADD COLUMN area TEXT;
  ALTER TABLE routine ADD COLUMN area TEXT;
  `,
  // Das Arbeitszimmer (arbeit.ts): Urlaub, was heute geschah, und drei kurze Sätze. Die festen Zeiten stehen in `setting`.
  `
  CREATE TABLE work_leave (
    first_day TEXT PRIMARY KEY,
    last_day TEXT NOT NULL,
    part TEXT NOT NULL CHECK (part IN ('ganz', 'vormittag', 'nachmittag')),
    kind TEXT NOT NULL CHECK (kind IN ('urlaub', 'krank'))
  );
  CREATE TABLE work_day (
    day TEXT PRIMARY KEY,
    steps TEXT NOT NULL DEFAULT '[]',
    away INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE work_note (
    kind TEXT PRIMARY KEY CHECK (kind IN ('morgen', 'nachher', 'meeting')),
    day TEXT NOT NULL,
    time TEXT NOT NULL,
    text TEXT NOT NULL
  );
  `,
  // Was zu einem Ticket gesagt wurde, und was Claude daran geändert hat (tickets.ts).
  `
  ALTER TABLE ticket ADD COLUMN log TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE ticket ADD COLUMN changes TEXT NOT NULL DEFAULT '[]';
  `,
];

export function openDatabase(path: string): DatabaseSync {
  // Über `getBuiltinModule`, weil Bundler "node:sqlite" teils nicht kennen.
  const { DatabaseSync: Database } = process.getBuiltinModule("node:sqlite");
  const db = new Database(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  migrate(db);
  return db;
}

function migrate(db: DatabaseSync): void {
  const { user_version: version } = db.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };
  for (let index = version; index < MIGRATIONS.length; index += 1) {
    db.exec(`BEGIN; ${MIGRATIONS[index]} PRAGMA user_version = ${index + 1}; COMMIT;`);
  }
}

const shared = globalThis as unknown as { damonDb?: DatabaseSync };
let current: DatabaseSync | null = null;

/** Erst beim ersten Zugriff öffnen: Der Build lädt dieses Modul ohne Datenbank. */
export function database(): DatabaseSync {
  if (!shared.damonDb) {
    const folder = process.env.DATEN_ORDNER || "./daten";
    mkdirSync(folder, { recursive: true });
    shared.damonDb = openDatabase(join(folder, "damon.db"));
  } else if (current !== shared.damonDb) {
    // Beim Entwickeln lädt Next dieses Modul neu, die Datenbank bleibt offen: Was neu dazukam, fehlt ihr dann noch.
    migrate(shared.damonDb);
  }
  current = shared.damonDb;
  return current;
}
