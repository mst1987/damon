import "server-only";

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { database } from "@/lib/db";
import type { Outcome } from "@/lib/handeln";
import { isProject, PROJECTS, type ProjectId } from "@/lib/projekte";
import { currentMessenger, type Messenger, type News, type Sent } from "@/lib/ticket-bote";
import { canUndo, checkTicket, draftFrom, inOrder, LETTERS, missingFor, readableByAll, undoDraft, type Change, type LetterKind, type LogLine, type Ticket, type TicketFields, type TicketState } from "@/lib/tickets-regeln";
import { addDays, nowLocal, type Now } from "@/lib/zeit";

/**
 * Die Tickets zu den eigenen Projekten: aufschreiben, freigeben, abschicken,
 * zurückbekommen, testen, OK. Hinaus geht nur, was der Nutzer angetippt hat, und
 * nur über den Boten (`ticket-bote.ts`). Mit dem OK kommt es ins Projekt, und je
 * nach Projekt geht es damit auch gleich online. Ob, stand vorher auf dem Knopf.
 */

type Tools = { db?: DatabaseSync; messenger?: Messenger; clock?: number };

const done = (text: string): Outcome => ({ ok: true, text });
const failed = (error: string): Outcome => ({ ok: false, error });
const GONE = "Das liegt hier nicht mehr so. Schau noch einmal nach.";
const PUBLIC = "Das kann danach jeder lesen. Sieh es dir noch einmal an und gib es dann frei.";
const quote = (title: string) => `„${title}“`;

const MINUTE = 60_000;
/** So lange lässt sich ein OK noch aufhalten, bevor es hinausgeht. */
export const SECOND_THOUGHTS_MS = MINUTE;
/** So lange gehört ein Brief dem, der ihn gerade abschickt. Danach gilt der Versuch als gescheitert. */
const HOLD_MS = 5 * MINUTE;
const AGAIN_MS = { voll: 10 * MINUTE, netz: 2 * MINUTE };
const REST_DAYS = 7;
/** So lange bleibt Fertiges liegen. */
const KEEP_DAYS = 14;

// --- Ablage ------------------------------------------------------------------

/** Was nur die Zustellung angeht und auf dem Server bleibt. */
type Post = { undoes: string | null; letter: LetterKind | null; letterText: string | null; heldUntil: number | null; carrier: string | null; ref: string | null };
type Row = Omit<Ticket, "done" | "choices" | "live" | "stoppable" | "log" | "changes"> & Post & { done: string; choices: string; live: number; log: string; changes: string };
type Stored = Ticket & Post;

const COLUMNS = "id, project, title, what, done, size, state, since, question, choices, reason, link, until, live, log, changes, undoes, letter, letter_text AS letterText, held_until AS heldUntil, carrier, ref";

const stored = (row: Row): Stored => ({
  ...row,
  project: isProject(row.project) ? row.project : null,
  done: JSON.parse(row.done) as string[],
  choices: JSON.parse(row.choices) as string[],
  log: JSON.parse(row.log) as LogLine[],
  changes: JSON.parse(row.changes) as Change[],
  live: row.live === 1,
  stoppable: row.letter !== null && row.heldUntil === null,
});

/** Das Ticket, wie es die Oberfläche und der Bote sehen. */
const shownOf = ({ id, project, title, what, done, size, state, since, question, choices, reason, link, until, live, stoppable, log, changes }: Stored): Ticket =>
  ({ id, project, title, what, done, size, state, since, question, choices, reason, link, until, live, stoppable, log, changes });

const find = (id: string, db: DatabaseSync): Stored | null => {
  const row = db.prepare(`SELECT ${COLUMNS} FROM ticket WHERE id = ? AND dropped = 0`).get(id) as Row | undefined;
  return row ? stored(row) : null;
};

/** Ändert ein Ticket nur, wenn es noch so steht, wie der Nutzer es gesehen hat. */
function shift(id: string, from: readonly TicketState[], set: Record<string, string | number | null>, db: DatabaseSync, only = ""): boolean {
  const names = Object.keys(set);
  const { changes } = db
    .prepare(`UPDATE ticket SET ${names.map((name) => `${name} = ?`).join(", ")} WHERE id = ? AND dropped = 0 AND state IN (${from.map(() => "?").join(", ")}) ${only}`)
    .run(...names.map((name) => set[name]), id, ...from);
  return changes === 1;
}

const moment = (clock: number) => { const { day, time } = nowLocal(new Date(clock)); return `${day} ${time}`; };

const MOST_LINES = 60;
/** Schreibt ins Gespräch zum Ticket. Zweimal hintereinander dasselbe steht nur einmal da. */
function notes(id: string, by: LogLine["by"], text: string, clock: number, db: DatabaseSync): void {
  const row = db.prepare("SELECT log FROM ticket WHERE id = ?").get(id) as { log: string } | undefined, log = row ? (JSON.parse(row.log) as LogLine[]) : [], last = log.at(-1);
  if (!row || (last?.by === by && last.text === text)) return;
  db.prepare("UPDATE ticket SET log = ? WHERE id = ?").run(JSON.stringify([...log, { at: moment(clock), by, text }].slice(-MOST_LINES)), id);
}

export type Board = { now: Now; tickets: Ticket[]; /** Es geht noch nichts an Claude, der Bote übt nur. */ probe: boolean };

/** Was im Zimmer liegt, schon geordnet. Wege und Schlüssel des Boten bleiben auf dem Server. */
export function loadBoard({ db = database(), messenger = currentMessenger(), clock = Date.now() }: Tools = {}): Board {
  endRehearsal(messenger, db);
  const now = nowLocal(new Date(clock));
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM ticket WHERE dropped = 0 AND (state <> 'drin' OR since >= ?) ORDER BY rowid`)
    .all(addDays(now.day, -KEEP_DAYS)) as Row[];
  return { now, tickets: inOrder(rows.map((row) => shownOf(stored(row))), now.day), probe: messenger.probe };
}

/** Kommt nach der Probe ein echter Bote, war alles Geprobte nicht echt: Es liegt wieder als Entwurf da. */
function endRehearsal({ probe }: Messenger, db: DatabaseSync) {
  if (probe) return;
  db.exec(`UPDATE ticket SET dropped = 1 WHERE undoes IN (SELECT id FROM ticket WHERE carrier = 'probe');
    UPDATE ticket SET state = 'entwurf', letter = NULL, letter_text = NULL, held_until = NULL, carrier = NULL, ref = NULL,
    question = NULL, choices = '[]', reason = NULL, link = NULL, until = NULL, live = 0, log = '[]', changes = '[]' WHERE carrier = 'probe'`);
}

// --- Aufschreiben ------------------------------------------------------------

export type Written = Outcome & { id?: string };

function add({ project, title, what, done: lines, size }: TicketFields, undoes: string | null, { db = database(), clock = Date.now() }: Tools): Written {
  const id = randomUUID();
  db.prepare("INSERT INTO ticket (id, project, title, what, done, size, since, undoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(id, project, title, what, JSON.stringify(lines), size, moment(clock), undoes);
  if (!undoes) notes(id, "du", what, clock, db);
  notes(id, "damon", undoes ? "Gibst du das frei, nimmt Claude die Änderung wieder zurück." : "Ich habe ein Ticket daraus gemacht. Lies es und gib es frei. Vorher geht nichts hinaus.", clock, db);
  return { ok: true, text: "Hab ich aufgeschrieben. Schau bitte drüber.", id };
}

/** Aus einem Satz ein Entwurf. Was noch fehlt, fragt Damon im Zimmer. `project`: Der Satz fiel vor dem Schirm dieses Projekts. */
export function write(said: string, tools: Tools = {}, project: ProjectId | null = null): Written {
  const draft = draftFrom(said);
  return draft ? add({ ...draft, project: project ?? draft.project }, null, tools) : failed("Sag mir kurz, was fehlt.");
}

/** Was schon unterwegs oder drin ist, nimmt nur ein neues Ticket zurück. Es geht denselben Weg, mit Freigabe und Test. */
export function undo(id: string, tools: Tools = {}): Written {
  const db = tools.db ?? database(), ticket = find(id, db);
  if (!ticket || !canUndo(ticket)) return failed(GONE);
  const open = db.prepare("SELECT id FROM ticket WHERE undoes = ? AND dropped = 0").get(id) as { id: string } | undefined;
  return open ? { ok: true, text: "Dafür liegt schon ein Ticket da.", id: open.id } : add(undoDraft(ticket), id, tools);
}

/** Umschreiben geht, solange es nicht bei Claude liegt. Ein gescheitertes wird dabei wieder zum Entwurf. */
export function change(id: string, fields: Parameters<typeof checkTicket>[0], { db = database(), clock = Date.now() }: Tools = {}): Outcome {
  const checked = checkTicket(fields);
  if (!checked.ok) return checked;
  const { project, title, what, done: lines, size } = checked.value;
  const before = find(id, db);
  // Was draussen schon bei einem Projekt liegt, zieht nicht in ein anderes um.
  if (before?.ref && before.project !== project) return failed("Das liegt schon bei diesem Projekt. Schreib für das andere ein neues Ticket.");
  const set = { project, title, what, done: JSON.stringify(lines), size, state: "entwurf", since: before?.state === "entwurf" ? before.since : moment(clock), until: null };
  if (!shift(id, ["entwurf", "gescheitert"], set, db)) return failed(GONE);
  notes(id, "damon", "Ist geändert. Lies es noch einmal und gib es dann frei.", clock, db);
  return done("Gespeichert");
}

export const discard = (id: string, { db = database() }: Tools = {}): Outcome =>
  shift(id, ["entwurf", "gescheitert"], { dropped: 1 }, db) ? done("Weggeworfen") : failed(GONE);

export function restore(id: string, { db = database() }: Tools = {}): Outcome {
  const { changes } = db.prepare("UPDATE ticket SET dropped = 0 WHERE id = ? AND dropped = 1").run(id);
  return changes === 1 ? done("Liegt wieder da") : failed(GONE);
}

/** Lässt eine Woche ruhen, was nicht ging. */
export function rest(id: string, { db = database(), clock = Date.now() }: Tools = {}): Outcome {
  const until = addDays(nowLocal(new Date(clock)).day, REST_DAYS);
  const text = "Bleibt liegen. In einer Woche erinnere ich dich.";
  if (!shift(id, ["gescheitert", "haengt"], { until }, db)) return failed(GONE);
  notes(id, "damon", text, clock, db);
  return done(text);
}

// --- Hinaus ------------------------------------------------------------------

/** `told`: Dem Nutzer stand vor dem Tipp da, dass es jeder lesen kann. Ohne das geht bei einem öffentlichen Projekt nichts hinaus. */
type Consent = { told: boolean };

/** Was der Nutzer angetippt hat, in seinem Gespräch. Hat er etwas geschrieben, steht das dort. */
const TAPPED: Record<LetterKind, string> = { ticket: "Freigegeben.", antwort: "", nacharbeit: "", nochmal: "Versuch es noch einmal.", uebernehmen: "Passt." };

function order(tickets: readonly Stored[], kind: LetterKind, text: string | null, { db, messenger, clock }: Required<Tools>): boolean {
  return tickets.map(({ id }) => {
    const goes = shift(id, LETTERS[kind], { state: "wartet", since: moment(clock), until: null, letter: kind, letter_text: text, send_at: clock, held_until: null, carrier: messenger.name }, db);
    if (goes) notes(id, "du", text ?? TAPPED[kind], clock, db);
    return goes;
  }).some(Boolean);
}

async function sendOff(ids: readonly string[], kind: LetterKind, text: string | null, { told }: Consent, tools: Tools, say: (away: number, waiting: number) => string): Promise<Outcome> {
  const all: Required<Tools> = { db: tools.db ?? database(), messenger: tools.messenger ?? currentMessenger(), clock: tools.clock ?? Date.now() };
  const tickets = [...new Set(ids)].slice(0, 20).flatMap((id) => find(id, all.db) ?? []).filter(({ state }) => LETTERS[kind].includes(state));
  if (tickets.length === 0) return failed(GONE);
  const unfinished = tickets.find((ticket) => missingFor(ticket));
  if (unfinished) return failed(`${quote(unfinished.title)}: ${missingFor(unfinished)}`);
  if (!told && readableByAll(tickets) > 0) return failed(PUBLIC);
  if (!order(tickets, kind, text, all)) return failed(GONE);

  await deliver(all, tickets.map(({ id }) => id));
  const after = tickets.flatMap(({ id }) => find(id, all.db) ?? []);
  const refused = after.find(({ state }) => state === "gescheitert");
  if (refused) return failed(refused.reason ?? "Das wurde nicht angenommen.");
  const waiting = after.filter(({ state }) => state === "wartet").length;
  return done(`${all.messenger.probe ? "Nur zur Probe. " : ""}${say(after.length - waiting, waiting)}`);
}

const COUNT = ["", "Eins ist", "Zwei sind", "Drei sind", "Vier sind", "Fünf sind"];
const how = (count: number) => COUNT[count] ?? `${count} sind`;
const LATER = "Gerade kommt nichts durch. Ich schicke es hoch, sobald Claude wieder etwas annimmt.";

/** Was Damon sagt, wenn mehrere auf einmal hinausgehen und vielleicht nicht alle gleich Platz haben. */
export function releasedText(away: number, waiting: number): string {
  if (away === 0) return LATER;
  if (waiting > 0) return `${how(away)} unterwegs. ${waiting === 1 ? "Eins steht" : `${waiting} stehen`} noch an, bis Claude wieder etwas annimmt.`;
  return `${away === 1 ? "Ist im Aufzug." : `${how(away)} im Aufzug.`} Es dauert ein paar Minuten, manchmal länger.`;
}

export const release = (ids: readonly string[], consent: Consent, tools: Tools = {}) => sendOff(ids, "ticket", null, consent, tools, releasedText);

const note = (text: string) => text.trim().slice(0, 1000);

export async function answer(id: string, text: string, consent: Consent, tools: Tools = {}): Promise<Outcome> {
  if (!note(text)) return failed("Was soll ich Claude antworten?");
  return sendOff([id], "antwort", note(text), consent, tools, (away) => (away ? "Hab ich Claude gesagt. Er macht weiter." : LATER));
}

export async function rework(id: string, text: string, consent: Consent, tools: Tools = {}): Promise<Outcome> {
  if (!note(text)) return failed("Schreib kurz dazu, was nicht stimmt.");
  return sendOff([id], "nacharbeit", note(text), consent, tools, (away) => (away ? "Hab ich dazugeschrieben. Claude bessert nach." : LATER));
}

export const retry = (id: string, consent: Consent, tools: Tools = {}) =>
  sendOff([id], "nochmal", null, consent, tools, (away) => (away ? "Claude versucht es noch einmal." : LATER));

/**
 * Das OK nach dem Test, immer nur für eines. `live` ist, was auf dem Knopf stand: Stimmt das mit dem Projekt nicht
 * überein, geschieht nichts. Hinaus geht es nach einer kurzen Bedenkzeit.
 */
export function accept(id: string, { live }: { live: boolean }, { db = database(), messenger = currentMessenger(), clock = Date.now() }: Tools = {}): Outcome {
  const ticket = find(id, db);
  if (!ticket?.project || ticket.carrier !== messenger.name) return failed(GONE);
  const { goesOnline } = PROJECTS[ticket.project];
  if (live !== goesOnline) return failed(goesOnline ? "Das ginge damit gleich online. Sieh es dir noch einmal an." : "Das ginge damit noch nicht online. Sieh es dir noch einmal an.");
  const set = { state: "uebergabe", live: live ? 1 : 0, since: moment(clock), until: null, letter: "uebernehmen", letter_text: null, send_at: clock + SECOND_THOUGHTS_MS, held_until: null };
  if (!shift(id, LETTERS.uebernehmen, set, db)) return failed(GONE);
  const text = live ? `${quote(ticket.title)} geht gleich online.` : `${quote(ticket.title)} wird übernommen, aber noch nicht online gestellt.`;
  notes(id, "du", TAPPED.uebernehmen, clock, db);
  notes(id, "damon", `${messenger.probe ? "Nur zur Probe: " : ""}${live ? "Geht in einer Minute online." : "Wird in einer Minute übernommen."} Bis dahin kannst du es dir anders überlegen.`, clock, db);
  return done(messenger.probe ? `${text} Nur zur Probe.` : text);
}

const TOO_LATE = "Das ist schon unterwegs und lässt sich nicht mehr aufhalten.";

/** Hält auf, was noch nicht draussen ist. Es liegt dann wieder da wie vorher. */
export function recall(id: string, { db = database(), clock = Date.now() }: Tools = {}): Outcome {
  const ticket = find(id, db);
  if (!ticket?.letter) return failed(TOO_LATE);
  // Nur was nach einem OK hängen blieb, trägt dabei noch seinen Grund.
  const [first, second] = LETTERS[ticket.letter];
  const back = { state: second && ticket.reason ? second : first, since: moment(clock), letter: null, letter_text: null, held_until: null };
  const held = shift(id, ["wartet", "uebergabe"], back, db, "AND letter IS NOT NULL AND held_until IS NULL");
  if (!held) return failed(TOO_LATE);
  const text = "Ist angehalten und liegt wieder da.";
  notes(id, "damon", text, clock, db);
  return done(text);
}

/** Schickt ab, was fällig ist. Jeden Brief nimmt sich genau einer, auch wenn zwei zugleich nachsehen. */
async function deliver({ db, messenger, clock }: Required<Tools>, only?: readonly string[]): Promise<void> {
  const due = db
    .prepare("SELECT id FROM ticket WHERE letter IS NOT NULL AND dropped = 0 AND carrier = ? AND send_at <= ? ORDER BY send_at, rowid")
    .all(messenger.name, clock) as { id: string }[];
  for (const { id } of due) {
    if (only && !only.includes(id)) continue;
    const mine = db.prepare("UPDATE ticket SET held_until = ? WHERE id = ? AND letter IS NOT NULL AND COALESCE(held_until, 0) <= ?").run(clock + HOLD_MS, id, clock);
    const ticket = mine.changes === 1 ? find(id, db) : null;
    if (!ticket?.letter) continue;

    const { letter: kind, letterText: text, ref } = ticket;
    const undoes = ticket.undoes === null ? null : ((db.prepare("SELECT ref FROM ticket WHERE id = ?").get(ticket.undoes) as { ref: string | null } | undefined)?.ref ?? null);
    const sent = await messenger.send({ kind, ticket: shownOf(ticket), ref, text, undoes }).catch((error: unknown): Sent => {
      console.error("tickets:", (error as Error).message);
      return { ok: false, why: "netz" };
    });
    const closed = { letter: null, letter_text: null, held_until: null };
    const from = ["wartet", "uebergabe"] as const, over = kind === "uebernehmen";
    if (sent.ok) {
      const state: Record<string, string | null> = over ? { reason: null } : { state: "abgeschickt", since: moment(clock), question: null, choices: "[]", reason: null };
      shift(id, from, { ...closed, ...state, ref: sent.ref }, db);
      if (!over) notes(id, "damon", messenger.probe ? "Nur zur Probe: Ich tue so, als wäre es bei Claude." : "Liegt jetzt bei Claude.", clock, db);
    } else if (sent.why === "nein") {
      shift(id, from, { ...closed, state: over ? "haengt" : "gescheitert", since: moment(clock), reason: sent.text.slice(0, 600) }, db);
      notes(id, "damon", sent.text.slice(0, 600), clock, db);
    } else {
      shift(id, from, { send_at: clock + AGAIN_MS[sent.why], held_until: null }, db);
      notes(id, "damon", LATER, clock, db);
      // Ist die Stunde voll, hat es für die übrigen auch keinen Zweck.
      if (sent.why === "voll") return;
    }
  }
}

// --- Zurück ------------------------------------------------------------------

const line = (value: unknown, most: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, most) : "");

const list = (value: unknown, most: number): unknown[] => (Array.isArray(value) ? value.slice(0, most) : []);
/** Was er geändert hat, kommt ebenfalls von aussen: geprüft und gekürzt. Eine Stelle, zu der nichts dasteht, fehlt. */
function placesFrom(value: unknown): Change[] {
  return list(value, 12).flatMap((one): Change[] => {
    const { place, before, after, code } = (one ?? {}) as Record<string, unknown>, lines = (from: unknown) => list(from, 8).map((each) => line(each, 300)).filter(Boolean);
    const change: Change = { place: line(place, 80) || "Im Projekt", before: lines(before), after: lines(after), code: list(code, 60).flatMap((each) => { const { sign, text } = (each ?? {}) as Record<string, unknown>; return (sign === "-" || sign === "+") && typeof text === "string" ? [{ sign, text: text.replace(/\s+$/, "").slice(0, 200) }] : []; }) };
    return change.before.length + change.after.length + change.code.length > 0 ? [change] : [];
  });
}

/** Was im Gespräch steht, wenn er sich meldet. Ohne eigenen Text sagt Damon, wie es steht. */
function toldBy({ state, text }: News, live: boolean, probe: boolean): Pick<LogLine, "by" | "text"> {
  const said = line(text, 600), plain = { arbeit: "Claude hat angefangen.", frage: "Claude hat eine Frage.", testen: "Claude ist fertig. Probier es bitte aus.", gescheitert: "Das ging nicht.", drin: live ? "Ist online." : "Ist übernommen, aber noch nicht online.", haengt: "Das ging nicht." }[state];
  return said ? { by: state === "haengt" ? "damon" : "claude", text: said } : { by: "damon", text: probe ? `Nur zur Probe: ${plain}` : plain };
}

/** Was Claude schreibt, kommt von aussen: gekürzt, und Verweise nur auf sichere Seiten. */
function changeFrom({ state, text, choices, link, changes }: News): Record<string, string | null> | null {
  const said = line(text, 600);
  // Eine Frage ohne Text könnte niemand beantworten.
  if (state === "frage" && !said) return null;
  return {
    state,
    question: state === "frage" ? said : null,
    choices: JSON.stringify(state === "frage" && Array.isArray(choices) ? choices.map((choice) => line(choice, 40)).filter(Boolean).slice(0, 3) : []),
    reason: state === "gescheitert" || state === "haengt" ? said || "Warum, steht leider nicht dabei." : null,
    ...(typeof link === "string" && /^https:\/\/\S+$/.test(link) && link.length <= 500 && { link }),
    ...(changes !== undefined && { changes: JSON.stringify(placesFrom(changes)) }),
  };
}

/** Was von wo aus geschehen darf: Ohne ein OK ist nie etwas „drin“. */
const AFTER_WORK: readonly TicketState[] = ["arbeit", "frage", "testen", "gescheitert"];
const AFTER_OK: readonly TicketState[] = ["drin", "haengt"];

/** Die Runde: abschicken, was fällig ist, und nachsehen, was zurück ist. Rückgabe: Hat sich etwas geändert? */
export async function tend({ db = database(), messenger = currentMessenger(), clock = Date.now() }: Tools = {}): Promise<boolean> {
  endRehearsal(messenger, db);
  const count = () => (db.prepare("SELECT total_changes() AS count").get() as { count: number }).count;
  const before = count();
  await deliver({ db, messenger, clock });

  const away = db
    .prepare("SELECT id, ref, state, live FROM ticket WHERE state IN ('abgeschickt', 'arbeit', 'uebergabe') AND letter IS NULL AND dropped = 0 AND carrier = ? AND ref IS NOT NULL")
    .all(messenger.name) as { id: string; ref: string; state: TicketState; live: number }[];
  if (away.length > 0) {
    const news = await messenger.look(away.map(({ ref }) => ref)).catch((error: unknown): News[] => {
      console.error("tickets:", (error as Error).message);
      return [];
    });
    for (const one of news) {
      const ticket = away.find(({ ref }) => ref === one.ref);
      const fits = ticket && ticket.state !== one.state && (ticket.state === "uebergabe" ? AFTER_OK : AFTER_WORK).includes(one.state);
      const set = fits ? changeFrom(one) : null;
      // Nur, wenn es inzwischen nicht schon weitergegangen ist.
      if (!ticket || !set || !shift(ticket.id, [ticket.state], { ...set, since: moment(clock) }, db, "AND letter IS NULL")) continue;
      const { by, text } = toldBy(one, ticket.live === 1, messenger.probe);
      notes(ticket.id, by, text, clock, db);
    }
  }
  return count() !== before;
}

