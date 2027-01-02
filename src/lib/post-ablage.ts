import "server-only";

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { setting } from "@/lib/aufgaben";
import { database } from "@/lib/db";
import type { ProviderName } from "@/lib/post-anbieter";
import { TOPICS, type Topic } from "@/lib/post-fragen";
import { isFolder, NOTHING, place, type Facts, type Folder, type Knowledge } from "@/lib/post-regeln";
import { lock } from "@/lib/post-schluessel";
import { shieldOfSender, type House, type OwnKind, type Shield, type ShieldKind } from "@/lib/post-schutz";
import { INBOX, type Access, type Spot } from "@/lib/post-verbindung";
import { addDays } from "@/lib/zeit";

/**
 * Was Damon von der Post in seiner Datenbank liegen hat. Nur die Dateien
 * `post*.ts` lesen diese Tabellen; im Plan, im Gespräch, in den Ideen, auf dem
 * Sperrbildschirm und in der Claude-App kommt daraus nichts vor.
 */

// --- Postfächer --------------------------------------------------------------

/** `schluessel`: Das Passwort lässt sich nicht mehr öffnen, weil `AUTH_SECRET` ein anderes ist. */
export type BoxState = "neu" | "ok" | "anmeldung" | "netz" | "schluessel";
export type Box = {
  id: string;
  provider: ProviderName;
  address: string;
  secret: string;
  state: BoxState;
  failures: number;
  nextAt: number;
  checkedAt: number | null;
  validity: string | null;
  contactsDay: string | null;
};

const BOX = `id, provider, address, secret, state, failures, next_at AS nextAt, checked_at AS checkedAt, validity, contacts_day AS contactsDay`;

export const boxes = (db: DatabaseSync = database()): Box[] => (db.prepare(`SELECT ${BOX} FROM mailbox ORDER BY rowid`).all() as Box[]).map((row) => ({ ...row }));
export const boxById = (id: string, db: DatabaseSync = database()): Box | null => (db.prepare(`SELECT ${BOX} FROM mailbox WHERE id = ?`).get(id) as Box | undefined) ?? null;

/** Legt ein Postfach an oder gibt einem vorhandenen ein neues Passwort. */
export function saveBox({ provider, address, password }: Access, db: DatabaseSync = database()): string {
  const before = db.prepare("SELECT id FROM mailbox WHERE address = ?").get(address) as { id: string } | undefined;
  const id = before?.id ?? randomUUID();
  const secret = lock(password, id);
  if (before) db.prepare("UPDATE mailbox SET secret = ?, state = 'neu', failures = 0, next_at = 0 WHERE id = ?").run(secret, id);
  else db.prepare("INSERT INTO mailbox (id, provider, address, secret) VALUES (?, ?, ?, ?)").run(id, provider, address, secret);
  return id;
}

/** Zugang, Mails, Entwürfe: alles weg, auch aus den freien Seiten der Datei. */
export function dropBox(id: string, db: DatabaseSync = database()): void {
  db.exec("PRAGMA secure_delete = ON");
  db.prepare("DELETE FROM mailbox WHERE id = ?").run(id);
  // Was er über Absender gelernt hat, sind auch Adressen aus der Post. Der Schutz bleibt: Wer das Postfach
  // neu anmeldet, soll nicht erst merken, dass er weg ist, wenn eine Mail schon bei Claude war. „Keine Familie“
  // geht mit: Dann fragt Damon eben noch einmal.
  if (boxes(db).length === 0) db.exec("DELETE FROM mail_rule WHERE kind NOT IN ('schutz', 'arbeit', 'schule', 'familie', 'ohne')");
  db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
}

export function noteBox(id: string, note: Pick<Box, "state" | "failures" | "nextAt"> & { checkedAt?: number; validity?: string }, db: DatabaseSync = database()): void {
  db.prepare("UPDATE mailbox SET state = ?, failures = ?, next_at = ?, checked_at = coalesce(?, checked_at), validity = coalesce(?, validity) WHERE id = ?").run(
    note.state, note.failures, note.nextAt, note.checkedAt ?? null, note.validity ?? null, id
  );
}

/** `day`: Die ganze Liste ist von heute. Ohne kommt nur jemand dazu. */
export function saveContacts(id: string, addresses: readonly string[], day: string | null, db: DatabaseSync = database()): void {
  const insert = db.prepare("INSERT OR IGNORE INTO mail_contact (mailbox_id, address) VALUES (?, ?)");
  for (const address of addresses) insert.run(id, address);
  if (day) db.prepare("UPDATE mailbox SET contacts_day = ? WHERE id = ?").run(day, id);
}

// --- Mails -------------------------------------------------------------------

/** `da`: liegt im Eingang. Sonst dort, wohin der Nutzer sie gelegt hat. */
export type Whereabouts = "da" | "archiv" | "papierkorb";
export type Mail = Spot & {
  id: string;
  boxId: string;
  refs: string | null;
  from: { name: string; address: string };
  replyTo: string | null;
  subject: string;
  day: string;
  time: string;
  excerpt: string;
  facts: Facts;
  /** Was Damon am Inhalt erkannt hat. Was der Nutzer dazu gesagt hat und die Frage nach der Familie kommen in `shieldFor` dazu. */
  shield: ShieldKind | null;
  folder: Folder;
  reason: string;
  byHand: boolean;
  seen: boolean;
  answered: boolean;
  /** „2027-01-05 07:00“: Vorher liegt sie nicht vorn. */
  until: string | null;
  state: Whereabouts;
  settledDay: string | null;
  draft: string | null;
  taskId: string | null;
};
type MailRow = Omit<Mail, "facts" | "from" | "byHand" | "seen" | "answered"> & { facts: string; fromName: string; fromAddress: string; byHand: number; seen: number; answered: number };

const MAIL = `id, mailbox_id AS boxId, place, uid, message_id AS messageId, refs, from_name AS fromName, from_address AS fromAddress, reply_to AS replyTo,
  subject, day, time, excerpt, facts, shield, folder, reason, by_hand AS byHand, seen, answered, until, state, settled_day AS settledDay, draft,
  (SELECT task.id FROM task WHERE task.id = mail.task_id AND task.dropped = 0) AS taskId`;

function toMail({ facts, fromName, fromAddress, ...row }: MailRow): Mail {
  let known = NOTHING;
  try {
    known = { ...NOTHING, ...(JSON.parse(facts) as Facts) };
  } catch {
    // Unlesbares heisst nur: nichts erkannt.
  }
  return {
    ...row,
    facts: known,
    from: { name: fromName, address: fromAddress },
    folder: isFolder(row.folder) ? row.folder : "lesen",
    byHand: row.byHand === 1,
    seen: row.seen === 1,
    answered: row.answered === 1,
  };
}

const select = (where: string, values: (string | number)[], db: DatabaseSync): Mail[] =>
  (db.prepare(`SELECT ${MAIL} FROM mail WHERE ${where}`).all(...values) as MailRow[]).map(toMail);

export const mailById = (id: string, db: DatabaseSync = database()): Mail | null => select("id = ?", [id], db)[0] ?? null;
export const allMails = (db: DatabaseSync = database()): Mail[] => select("true ORDER BY day DESC, time DESC, id", [], db);
export const inboxOf = (boxId: string, db: DatabaseSync = database()): Mail[] => select("mailbox_id = ? AND place = ?", [boxId, INBOX], db);
export const twinsOf = (boxId: string, messageId: string, db: DatabaseSync = database()): Mail[] => select("mailbox_id = ? AND message_id = ?", [boxId, messageId], db);

export type NewMail = Omit<Mail, "id" | "folder" | "reason" | "byHand" | "until" | "state" | "settledDay" | "draft" | "taskId">;

export function insertMail(mail: NewMail, db: DatabaseSync = database()): void {
  const { folder, reason } = place({ facts: mail.facts, shield: shieldFor(mail, house(db)), answered: mail.answered }, knowledge(mail.from.address, db));
  // Dieselbe Mail zweimal: Die zweite Zeile fällt am eindeutigen Platz weg.
  db.prepare(
    `INSERT OR IGNORE INTO mail (id, mailbox_id, place, uid, message_id, refs, from_name, from_address, reply_to, subject, day, time, excerpt, facts, shield, folder, reason, seen, answered)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    randomUUID(), mail.boxId, mail.place, mail.uid, mail.messageId, mail.refs, mail.from.name, mail.from.address, mail.replyTo, mail.subject, mail.day, mail.time,
    mail.excerpt, JSON.stringify(mail.facts), mail.shield, folder, reason, Number(mail.seen), Number(mail.answered)
  );
}

const COLUMN = {
  place: "place", uid: "uid", excerpt: "excerpt", shield: "shield", folder: "folder", reason: "reason", until: "until", state: "state",
  settledDay: "settled_day", draft: "draft", taskId: "task_id", byHand: "by_hand", seen: "seen", answered: "answered",
} as const;
type Change = Partial<Pick<Mail, keyof typeof COLUMN>>;

export function changeMail(id: string, change: Change, db: DatabaseSync = database()): void {
  const entries = Object.entries(change) as [keyof typeof COLUMN, string | number | boolean | null][];
  if (entries.length === 0) return;
  db.prepare(`UPDATE mail SET ${entries.map(([name]) => `${COLUMN[name]} = ?`).join(", ")} WHERE id = ?`).run(
    ...entries.map(([, value]) => (typeof value === "boolean" ? Number(value) : value)),
    id
  );
}

export const dropMail = (id: string, db: DatabaseSync = database()): void => void db.prepare("DELETE FROM mail WHERE id = ?").run(id);

/** Wie lange Damon seine Kopie behält. Im Postfach selbst räumt er nichts weg. */
export const KEEP_SETTLED_DAYS = 14;
export const LOOK_BACK_DAYS = 21;
const KEEP_OPEN_DAYS = 60;

export function tidyMails(today: string, db: DatabaseSync = database()): void {
  db.exec("PRAGMA secure_delete = ON");
  db.prepare(
    `DELETE FROM mail WHERE id NOT IN (SELECT mail_id FROM mail_out WHERE state IN ('wartet', 'geht')) AND (
       (state <> 'da' AND settled_day < ?) OR
       (state = 'da' AND (until IS NULL OR until < ?) AND ((folder IN ('lesen', 'werbung') AND day < ?) OR day < ?)))`
  ).run(addDays(today, -KEEP_SETTLED_DAYS), today, addDays(today, -LOOK_BACK_DAYS - 2), addDays(today, -KEEP_OPEN_DAYS));
  db.prepare("DELETE FROM mail_rule WHERE active = 0 AND day < ?").run(addDays(today, -7));
}

// --- Gelernt -----------------------------------------------------------------

/**
 * `immer` und `nie`: ob ein Absender wichtig ist. `fach`: wohin der Nutzer seine
 * Mails gelegt hat, ab zweimal gilt es. `schutz`, `arbeit`, `schule`, `familie`:
 * geht nie an Claude, als Adresse oder mit „@“ vorn für alles von dort. `fremd`:
 * eine private Adresse, von der er gesagt hat, dass sie keine Familie ist.
 * `ohne`: „Gibt es nicht“ zu einer der drei Fragen, sie steht statt des Absenders.
 */
export type RuleKind = "immer" | "nie" | "fach" | ProtectKind | "fremd" | "ohne";
export type ProtectKind = "schutz" | "arbeit" | "schule" | "familie";
export type Rule = { id: number; sender: string; kind: RuleKind; folder: Folder | null; count: number; day: string };
export const LEARNS_AT = 2;

export const rules = (db: DatabaseSync = database()): Rule[] =>
  (db.prepare("SELECT id, sender, kind, folder, count, day FROM mail_rule WHERE active = 1 ORDER BY id DESC").all() as Rule[]).map((row) => ({ ...row }));
export const rulesFor = (sender: string, db: DatabaseSync = database()): Rule[] => rules(db).filter((rule) => rule.sender === sender);

const PROTECTS: Record<ProtectKind, OwnKind> = { schutz: "eigene", arbeit: "arbeit", schule: "schule", familie: "familie" };
export const isProtectKind = (kind: string): kind is ProtectKind => Object.hasOwn(PROTECTS, kind);
export const FAMILY_NAMES = "post-familienname";
export const familyNames = (db: DatabaseSync = database()): string[] => (setting(FAMILY_NAMES, db) ?? "").split(",").map((name) => name.trim()).filter(Boolean);

/** Alles, was der Nutzer zum Schutz gesagt hat. Danach richtet sich jede Prüfung. */
export function house(db: DatabaseSync = database()): House {
  const all = rules(db);
  return {
    entries: all.flatMap(({ sender, kind }) => (isProtectKind(kind) ? [{ sender, kind: PROTECTS[kind] }] : [])),
    strangers: all.flatMap(({ sender, kind }) => (kind === "fremd" ? [sender] : [])),
    names: familyNames(db),
    me: boxes(db).map(({ address }) => address),
  };
}

/** Zu welchen Fragen schon etwas eingetragen ist. */
function told(all: readonly Rule[], db: DatabaseSync): Topic[] {
  const names = familyNames(db).length > 0;
  return TOPICS.filter((topic) => (topic === "familie" ? names : all.some(({ kind }) => kind === topic)));
}

/** Die offenen Fragen. Gerechnet aus dem, was jetzt da ist: Ist der letzte Eintrag weg, ist auch die Frage wieder offen. */
export function openTopics(db: DatabaseSync = database()): Topic[] {
  const all = rules(db);
  const known = told(all, db);
  return TOPICS.filter((topic) => !known.includes(topic) && !all.some(({ kind, sender }) => kind === "ohne" && sender === topic));
}

/** „Gibt es nicht“ gilt nur, solange nichts eingetragen ist. Sonst käme es beim Löschen wieder zum Vorschein. Gibt zurück, was es abschaltet. */
export function dropNone(day: string, db: DatabaseSync = database()): number[] {
  const all = rules(db);
  const known: readonly string[] = told(all, db);
  const ids = all.flatMap(({ id, kind, sender }) => (kind === "ohne" && known.includes(sender) ? [id] : []));
  switchRules(ids, false, day, db);
  return ids;
}

export function addRule({ sender, kind, folder, count, day }: Omit<Rule, "id">, db: DatabaseSync = database()): number {
  return Number(db.prepare("INSERT INTO mail_rule (sender, kind, folder, count, day) VALUES (?, ?, ?, ?, ?)").run(sender, kind, folder, count, day).lastInsertRowid);
}

/** Regeln werden nie überschrieben, nur ab- und wieder angeschaltet. So lässt sich jeder Schritt zurücknehmen. */
export function switchRules(ids: readonly number[], active: boolean, day: string, db: DatabaseSync = database()): string[] {
  const change = db.prepare("UPDATE mail_rule SET active = ?, day = ? WHERE id = ? RETURNING sender");
  return ids.flatMap((id) => (change.all(Number(active), day, id) as { sender: string }[]).map(({ sender }) => sender));
}

function knowledge(sender: string, db: DatabaseSync): Knowledge {
  const known = db.prepare("SELECT 1 FROM mail_contact WHERE address = ?").get(sender) !== undefined;
  const mine = rulesFor(sender, db);
  const habit = mine.find(({ kind, count }) => kind === "fach" && count >= LEARNS_AT)?.folder ?? null;
  const has = (kind: RuleKind) => mine.some((rule) => rule.kind === kind);
  return { known, rule: has("immer") ? "wichtig" : (habit ?? (has("nie") ? "nie-wichtig" : null)) };
}

/** Der Schutz einer gespeicherten Mail: was der Nutzer will, was Damon erkannt hat, zuletzt die Frage nach der Familie. */
export const shieldFor = (mail: Pick<Mail, "from" | "replyTo" | "shield">, home: House): Shield | null => shieldOfSender(mail, mail.shield, home);

/** Legt neu ein, was der Nutzer nicht selbst gelegt hat. Ohne Absender: alles. */
export function sortAgain(only: { sender?: string; id?: string }, db: DatabaseSync = database()): void {
  const home = house(db);
  const list = only.id ? select("id = ?", [only.id], db) : only.sender ? select("from_address = ?", [only.sender], db) : select("true", [], db);
  for (const mail of list) {
    if (mail.byHand) continue;
    const next = place({ facts: mail.facts, shield: shieldFor(mail, home), answered: mail.answered }, knowledge(mail.from.address, db));
    if (next.folder !== mail.folder || next.reason !== mail.reason) changeMail(mail.id, next, db);
  }
}

// --- Hinaus ------------------------------------------------------------------

/** `wartet` und `geht` sind unterwegs, alles andere sagt, warum sie liegen blieb. */
export type OutState = "wartet" | "geht" | "anmeldung" | "netz" | "abgelehnt" | "unklar";
export type Out = { id: string; mailId: string; recipient: string; subject: string; text: string; messageId: string; sendAt: number; state: OutState };
const OUT = "id, mail_id AS mailId, recipient, subject, text, message_id AS messageId, send_at AS sendAt, state";

export const outgoing = (db: DatabaseSync = database()): Out[] => (db.prepare(`SELECT ${OUT} FROM mail_out ORDER BY send_at`).all() as Out[]).map((row) => ({ ...row }));

export function addOut(out: Omit<Out, "id" | "state">, db: DatabaseSync = database()): string {
  const id = randomUUID();
  db.prepare("DELETE FROM mail_out WHERE mail_id = ?").run(out.mailId);
  db.prepare("INSERT INTO mail_out (id, mail_id, recipient, subject, text, message_id, send_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    id, out.mailId, out.recipient, out.subject, out.text, out.messageId, out.sendAt
  );
  return id;
}

/** Nimmt genau eine wartende Antwort an sich. Wer sie zuerst bekommt, hat sie; so geht nichts zweimal hinaus. */
export function claimOut(id: string, to: OutState, at: number, db: DatabaseSync = database()): Out | null {
  const row = db.prepare(`UPDATE mail_out SET state = ?, send_at = ? WHERE id = ? AND state = 'wartet' RETURNING ${OUT}`).get(to, at, id) as Out | undefined;
  return row ? { ...row } : null;
}

/** Hält eine wartende Antwort auf. `false`: Sie ist schon unterwegs. */
export const recallOut = (id: string, db: DatabaseSync = database()): boolean => db.prepare("DELETE FROM mail_out WHERE id = ? AND state = 'wartet'").run(id).changes > 0;

/** Räumt den Hinweis auf eine liegen gebliebene Antwort weg. */
export const clearOut = (id: string, db: DatabaseSync = database()): void => void db.prepare("DELETE FROM mail_out WHERE id = ? AND state NOT IN ('wartet', 'geht')").run(id);

export const dropOut = (id: string, db: DatabaseSync = database()): void => void db.prepare("DELETE FROM mail_out WHERE id = ?").run(id);

/** Nicht hinausgegangen: Der Text ist wieder Entwurf, hier bleibt nur der Grund. */
export function failOut({ id, mailId, text }: Out, state: OutState, db: DatabaseSync = database()): void {
  db.prepare("UPDATE mail_out SET state = ?, text = '' WHERE id = ?").run(state, id);
  db.prepare("UPDATE mail SET draft = ? WHERE id = ? AND draft IS NULL").run(text, mailId);
}
