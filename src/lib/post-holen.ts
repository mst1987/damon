import "server-only";

import type { DatabaseSync } from "node:sqlite";

import { database } from "@/lib/db";
import {
  boxById,
  boxes,
  changeMail,
  claimOut,
  dropMail,
  dropOut,
  failOut,
  inboxOf,
  insertMail,
  LOOK_BACK_DAYS,
  mailById,
  noteBox,
  outgoing,
  saveContacts,
  sortAgain,
  tidyMails,
  twinsOf,
  type Box,
  type NewMail,
} from "@/lib/post-ablage";
import { NOTHING, recognise } from "@/lib/post-regeln";
import { unlock } from "@/lib/post-schluessel";
import { contentShield } from "@/lib/post-schutz";
import { excerptOf, readMail, textOf } from "@/lib/post-text";
import { carrier, INBOX, PostError, troubleOf, type Access, type Arrived, type Carrier } from "@/lib/post-verbindung";
import { nowLocal } from "@/lib/zeit";

/**
 * Holt die Post und bringt fertige Antworten weg. Läuft über die innere Uhr und
 * auf „Jetzt holen“. Jedes Postfach für sich: Klemmt eines, kommen die anderen
 * trotzdem. Ins Protokoll kommt nur die Art des Fehlers, nie Adresse oder Betreff.
 *
 * Claude kommt hier nicht vor, und das soll so bleiben.
 */

const MINUTE = 60_000;
const EVERY = 5 * MINUTE;
/** So oft darf ein Passwort falsch sein, ohne dass der Anbieter das Konto sperrt. */
const AFTER_REFUSAL = 6 * 60 * MINUTE;
const AT_ONCE = 60;
const CONTACT_DAYS = 180;

export function accessOf({ id, provider, address, secret }: Box): Access {
  const password = unlock(secret, id);
  if (password === null) throw new PostError("anmeldung");
  return { provider, address, password };
}

/** Aus einer angekommenen Mail wird das Wenige, was Damon behält. */
export function digest(boxId: string, mail: Arrived): NewMail {
  const { day, time } = nowLocal(mail.at);
  const base = {
    boxId, place: INBOX, uid: mail.uid, messageId: mail.messageId, refs: mail.references, from: mail.from, replyTo: mail.replyTo,
    subject: mail.subject, day, time, seen: mail.seen, answered: mail.answered,
  };
  try {
    const { fresh, all, hosts, complete } = readMail(mail.body, mail.subject);
    const shield = contentShield({ from: mail.from, replyTo: mail.replyTo, subject: mail.subject, text: all, hosts, attachments: mail.attachments.map(({ name }) => name), complete });
    const facts = recognise({ from: mail.from, subject: mail.subject, text: textOf(fresh), headers: mail.headers, attachments: mail.attachments, day });
    // Ein Anmeldecode hat in der Datenbank nichts verloren.
    return { ...base, excerpt: shield?.kind === "code" ? "" : excerptOf(fresh), facts, shield: shield?.kind ?? null };
  } catch {
    // Eine einzelne kaputte Mail hält die anderen nicht auf.
    return { ...base, excerpt: "", facts: NOTHING, shield: "unklar" };
  }
}

type Tools = { carrier?: Carrier; db?: DatabaseSync; at?: number };

const shared = globalThis as unknown as { damonPostHolen?: Map<string, Promise<boolean>>; damonPostUhr?: boolean };
const running = (shared.damonPostHolen ??= new Map());

/** Sieht in einem Postfach nach. `true`, wenn es geklappt hat. Wirft nie. */
export function collectBox(id: string, tools: Tools = {}): Promise<boolean> {
  const busy = running.get(id);
  if (busy) return busy;
  const run = collect(id, tools).finally(() => running.delete(id));
  running.set(id, run);
  return run;
}

async function collect(id: string, { carrier: line = carrier, db = database(), at = Date.now() }: Tools): Promise<boolean> {
  const box = boxById(id, db);
  if (!box) return false;
  if (unlock(box.secret, box.id) === null) {
    noteBox(id, { state: "schluessel", failures: box.failures + 1, nextAt: at + AFTER_REFUSAL }, db);
    return false;
  }
  const { day } = nowLocal(new Date(at));
  try {
    const access = accessOf(box);
    const known = inboxOf(id, db).flatMap(({ uid }) => (uid === null ? [] : [uid]));
    const found = await line.inbox(access, { since: new Date(at - LOOK_BACK_DAYS * 24 * 60 * MINUTE), known, validity: box.validity, limit: AT_ONCE });
    if (!boxById(id, db)) return false;

    db.exec("BEGIN");
    try {
      // Hat das Postfach neu gezählt, gelten die alten Nummern nicht mehr. Über die Kennung finden sie sich wieder.
      if (box.validity !== null && box.validity !== found.validity) for (const mail of inboxOf(id, db)) changeMail(mail.id, { uid: null }, db);
      else {
        const present = new Map(found.present.map((mail) => [mail.uid, mail]));
        const leaving = new Set(outgoing(db).flatMap(({ mailId, state }) => (state === "wartet" || state === "geht" ? [mailId] : [])));
        for (const mail of inboxOf(id, db)) {
          if (mail.uid === null || !known.includes(mail.uid)) continue;
          const there = present.get(mail.uid);
          // Anderswo erledigt. Eine Antwort, die gerade hinausgeht, nimmt Damon aber nicht mit weg.
          if (!there) {
            if (!leaving.has(mail.id)) dropMail(mail.id, db);
          } else if ((there.seen && !mail.seen) || (there.answered && !mail.answered)) {
            changeMail(mail.id, { seen: mail.seen || there.seen, answered: mail.answered || there.answered }, db);
            if (there.answered) sortAgain({ id: mail.id }, db);
          }
        }
      }
      for (const mail of found.fresh) {
        const twins = mail.messageId ? twinsOf(id, mail.messageId, db) : [];
        if (twins.some(({ place, uid }) => place === INBOX && uid === mail.uid)) continue;
        // Zurück im Eingang, oder mit neuer Nummer: dieselbe Mail, mit allem, was er schon von ihr weiss.
        const back = twins.find(({ place, uid }) => place !== INBOX || uid === null);
        if (back) changeMail(back.id, { place: INBOX, uid: mail.uid, state: "da", settledDay: null }, db);
        else insertMail(digest(id, mail), db);
      }
      noteBox(id, { state: "ok", failures: 0, nextAt: at + (found.more ? MINUTE : EVERY), checkedAt: at, validity: found.validity }, db);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }

    if (box.contactsDay !== day) {
      // Ohne den Ordner „Gesendet“ geht es auch, dann weiss er nur weniger.
      const people = await line.contacts(access, new Date(at - CONTACT_DAYS * 24 * 60 * MINUTE)).catch(() => []);
      if (!boxById(id, db)) return false;
      saveContacts(id, people, day, db);
      sortAgain({}, db);
    }
    return true;
  } catch (error) {
    const refused = troubleOf(error) === "anmeldung";
    const failures = box.failures + 1;
    const wait = refused ? AFTER_REFUSAL : Math.min(EVERY * 2 ** (failures - 1), 60 * MINUTE);
    noteBox(id, { state: refused ? "anmeldung" : "netz", failures, nextAt: at + wait }, db);
    if (failures === 1) console.error("post: holen,", error instanceof PostError ? error.trouble : "interner Fehler");
    return false;
  }
}

/** Alle Postfächer, die dran sind, nacheinander. `force`: der Nutzer hat selbst darum gebeten. */
export async function collectPost({ force = false, ...tools }: Tools & { force?: boolean } = {}): Promise<{ asked: number; failed: number }> {
  const { db = database(), at = Date.now() } = tools;
  const due = boxes(db).filter(({ nextAt }) => force || nextAt <= at);
  let failed = 0;
  for (const { id } of due) if (!(await collectBox(id, { ...tools, db, at }))) failed += 1;
  return { asked: due.length, failed };
}

/** Länger darf ein Versand nicht dauern. Danach weiss Damon nicht, was aus ihm wurde. */
const LOST_AFTER = 5 * MINUTE;

/**
 * Bringt weg, was der Nutzer abgeschickt hat und dessen Frist um ist. Nie ein
 * zweiter Versuch von allein: Lieber fragt Damon, als dass eine Antwort doppelt ankommt.
 */
export async function sendDue({ carrier: line = carrier, db = database(), at = Date.now() }: Tools = {}): Promise<void> {
  for (const waiting of outgoing(db)) {
    if (waiting.state === "geht" && waiting.sendAt < at - LOST_AFTER) failOut(waiting, "unklar", db);
    if (waiting.state !== "wartet" || waiting.sendAt > at) continue;
    const out = claimOut(waiting.id, "geht", at, db);
    const mail = out && mailById(out.mailId, db);
    const box = mail && boxById(mail.boxId, db);
    if (!out || !mail || !box) continue;
    const letter = { to: out.recipient, subject: out.subject, text: out.text, messageId: out.messageId, inReplyTo: mail.messageId, references: [mail.refs, mail.messageId].filter(Boolean).join(" ") || null };
    try {
      await line.send(accessOf(box), letter);
    } catch (error) {
      const trouble = troubleOf(error);
      failOut(out, trouble === "anmeldung" || trouble === "abgelehnt" || trouble === "unklar" ? trouble : "netz", db);
      console.error("post: abschicken,", trouble);
      continue;
    }
    dropOut(out.id, db);
    changeMail(mail.id, { answered: true, draft: null }, db);
    saveContacts(box.id, [out.recipient], null, db);
    sortAgain({ id: mail.id }, db);
    // Angekommen ist sie. Fehlt danach die Kopie oder der Vermerk, ist das kein Grund, etwas anderes zu behaupten.
    await line.file(accessOf(box), letter, mail).catch((error: unknown) => console.error("post: Kopie ablegen,", troubleOf(error)));
  }
}

/** Einmal je Minute, aus der inneren Uhr. Hält dort nichts auf und wirft nie. */
export async function postTick(tools: Tools = {}): Promise<void> {
  if (shared.damonPostUhr) return;
  shared.damonPostUhr = true;
  try {
    const db = tools.db ?? database();
    if (boxes(db).length === 0) return;
    await sendDue(tools);
    await collectPost(tools);
    tidyMails(nowLocal(new Date(tools.at ?? Date.now())).day, db);
  } catch (error) {
    console.error("post: Uhr,", error instanceof PostError ? error.trouble : "interner Fehler");
  } finally {
    shared.damonPostUhr = false;
  }
}
