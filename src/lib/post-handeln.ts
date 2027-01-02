import "server-only";

import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { saveSetting } from "@/lib/aufgaben";
import { database } from "@/lib/db";
import type { Outcome } from "@/lib/handeln";
import {
  addOut,
  addRule,
  boxById,
  boxes,
  changeMail,
  dropBox,
  dropMail,
  dropNone,
  FAMILY_NAMES,
  familyNames,
  LEARNS_AT,
  mailById,
  openTopics,
  outgoing,
  recallOut,
  rules,
  rulesFor,
  saveBox,
  sortAgain,
  switchRules,
  type Mail,
  type ProtectKind,
  type RuleKind,
} from "@/lib/post-ablage";
import { PROVIDER_LABELS, providerOf } from "@/lib/post-anbieter";
import { accessOf, collectBox, sendDue } from "@/lib/post-holen";
import type { Topic } from "@/lib/post-fragen";
import { FOLDER_NAMES, type Folder } from "@/lib/post-regeln";
import { canLock } from "@/lib/post-schluessel";
import { isFamilyName, isPrivate } from "@/lib/post-schutz";
import { ADDRESS, oneLine, visible } from "@/lib/post-text";
import { carrier, forgetLine, troubleOf, type Carrier, type Trouble } from "@/lib/post-verbindung";
import { nowLocal, relativeDay } from "@/lib/zeit";
import type { Undo } from "@/lib/zurueck";

/**
 * Was mit einer Mail geschehen kann. Alles hier folgt auf einen Tipp des
 * Nutzers, nichts davon löst Damon selbst aus, und jeder Schritt lässt sich
 * zurücknehmen. Endgültig gelöscht wird im Postfach nie.
 *
 * Die Sätze nennen weder Absender noch Betreff: Sie stehen auch dort, wo andere
 * mitlesen könnten.
 */

type Tools = { carrier?: Carrier; db?: DatabaseSync };
type PostUndo = Extract<Undo, { was: "post" }>;

const done = (text: string, undo?: Undo): Outcome => ({ ok: true, text, ...(undo && { undo }) });
const failed = (error: string): Outcome => ({ ok: false, error });
const GONE = "Diese Mail habe ich nicht mehr.";

export const TROUBLES: Record<Trouble, string> = {
  anmeldung: "Die Anmeldung am Postfach klappt nicht mehr.",
  netz: "Dein Postfach ist gerade nicht erreichbar.",
  weg: "Die Mail liegt nicht mehr dort, wo sie war.",
  "geht-nicht": "Dein Postfach lässt das nicht zu.",
  abgelehnt: "Dein Postfach hat die Antwort nicht angenommen.",
  unklar: "Ich weiß nicht, ob die Antwort angekommen ist. Sieh lieber unter „Gesendet“ nach.",
};

const before = ({ id, byHand, folder, until }: Mail, rule: Partial<Pick<PostUndo, "off" | "on">> = {}): PostUndo => ({
  was: "post", id, folder: byHand ? folder : null, until, off: [], on: [], ...rule,
});

// --- Weglegen ----------------------------------------------------------------

async function put(mail: Mail, to: "archiv" | "papierkorb" | "eingang", { carrier: line = carrier, db = database() }: Tools): Promise<string | null> {
  const box = boxById(mail.boxId, db);
  if (!box) return GONE;
  try {
    const spot = await line.move(accessOf(box), mail, to);
    changeMail(mail.id, { ...spot, ...(to === "eingang" ? { state: "da", settledDay: null } : { state: to, settledDay: nowLocal().day, until: null }) }, db);
    return null;
  } catch (error) {
    const trouble = troubleOf(error);
    if (trouble !== "weg") return TROUBLES[trouble];
    dropMail(mail.id, db);
    return "Die Mail liegt dort nicht mehr. Ich habe sie auch hier weggenommen.";
  }
}

async function away(id: string, to: "archiv" | "papierkorb", text: string, tools: Tools): Promise<Outcome> {
  const mail = mailById(id, tools.db);
  if (!mail) return failed(GONE);
  const problem = mail.state === to ? null : await put(mail, to, tools);
  return problem ? failed(problem) : done(text, before(mail));
}

export const settle = (id: string, tools: Tools = {}) => away(id, "archiv", "Erledigt, liegt im Archiv", tools);
export const trash = (id: string, tools: Tools = {}) => away(id, "papierkorb", "Liegt im Papierkorb", tools);

/** Holt etwas Weggelegtes wieder hervor, auch Tage später. */
export async function bringBack(id: string, tools: Tools = {}): Promise<Outcome> {
  const mail = mailById(id, tools.db);
  if (!mail) return failed(GONE);
  const problem = mail.state === "da" ? null : await put(mail, "eingang", tools);
  return problem ? failed(problem) : done("Liegt wieder im Eingang");
}

export function later(id: string, { day, time }: { day: string; time: string }, { db = database() }: Tools = {}): Outcome {
  const mail = mailById(id, db);
  if (!mail || mail.state !== "da") return failed(GONE);
  const now = nowLocal();
  if (`${day} ${time}` <= `${now.day} ${now.time}`) return failed("Das ist schon vorbei.");
  changeMail(id, { until: `${day} ${time}` }, db);
  return done(`Kommt ${relativeDay(day, now.day)} um ${time} wieder`, before(mail));
}

// --- Sortieren und lernen ----------------------------------------------------

/** Eine neue Regel für den Absender. Was ihr widerspricht, ruht, statt zu verschwinden. */
function learn(mail: Mail, kind: RuleKind, replaces: readonly RuleKind[], db: DatabaseSync, more: { folder?: Folder; count?: number; sender?: string } = {}): PostUndo {
  const { day } = nowLocal();
  const sender = more.sender ?? mail.from.address;
  const on = rulesFor(sender, db).flatMap((rule) => (replaces.includes(rule.kind) ? [rule.id] : []));
  switchRules(on, false, day, db);
  const id = addRule({ sender, kind, folder: more.folder ?? null, count: more.count ?? 1, day }, db);
  return before(mail, { off: [id], on });
}

export function putIn(id: string, folder: Folder, { db = database() }: Tools = {}): Outcome {
  const mail = mailById(id, db);
  if (!mail || mail.state !== "da") return failed(GONE);
  const text = `Liegt jetzt unter „${FOLDER_NAMES[folder]}“`;
  if (mail.folder === folder) return done(text);
  changeMail(id, { folder, byHand: true, reason: "Hierhin hast du sie gelegt." }, db);
  if (!mail.from.address) return done(text, before(mail));
  const habit = rulesFor(mail.from.address, db).find(({ kind }) => kind === "fach");
  const count = habit?.folder === folder ? habit.count + 1 : 1;
  const undo = learn(mail, "fach", ["fach"], db, { folder, count });
  sortAgain({ sender: mail.from.address }, db);
  return done(count === LEARNS_AT ? `${text}. Von dort lege ich ab jetzt alles dahin` : text, undo);
}

function judge(id: string, kind: "immer" | "nie", text: string, { db = database() }: Tools): Outcome {
  const mail = mailById(id, db);
  if (!mail) return failed(GONE);
  if (!mail.from.address) return failed("Diese Mail nennt keinen Absender, den ich mir merken kann.");
  const undo = learn(mail, kind, ["immer", "nie", "fach"], db);
  changeMail(id, { byHand: false }, db);
  sortAgain({ sender: mail.from.address }, db);
  return done(text, undo);
}

export const always = (id: string, tools: Tools = {}) => judge(id, "immer", "Gemerkt, dieser Absender liegt immer vorn", tools);
export const never = (id: string, tools: Tools = {}) => judge(id, "nie", "Gemerkt, dieser Absender ist dir nicht wichtig", tools);

const KEPT = "Gemerkt, geht nie an Claude";
/** Ein Absender hat nur eine davon. */
const SAYS_WHO = ["schutz", "arbeit", "schule", "familie"] as const;

/** `wide`: alles, was von derselben Firma oder Stelle kommt. Wo jeder ein Postfach hat, gilt es nur für die eine Adresse. */
export function protect(id: string, wide: boolean, { db = database() }: Tools = {}): Outcome {
  const mail = mailById(id, db);
  if (!mail) return failed(GONE);
  const { address } = mail.from;
  if (!address) return failed("Ohne Absender geht sie ohnehin nie an Claude.");
  const sender = wide && !isPrivate(address) ? `@${address.slice(address.lastIndexOf("@") + 1)}` : address;
  const undo = learn(mail, "schutz", SAYS_WHO, db, { sender });
  sortAgain({}, db);
  return done("Geschützt, geht nie an Claude", undo);
}

/** Eine Regel ohne Mail, aus den Einstellungen oder als Antwort auf eine Frage. */
function note(sender: string, kind: RuleKind, replaces: readonly RuleKind[], text: string, db: DatabaseSync): Outcome {
  const known = rulesFor(sender, db);
  const off = known.flatMap((rule) => (rule.kind !== kind && replaces.includes(rule.kind) ? [rule.id] : []));
  if (off.length === 0 && known.some((rule) => rule.kind === kind)) return done("Das weiß ich schon");
  const { day } = nowLocal();
  switchRules(off, false, day, db);
  const id = addRule({ sender, kind, folder: null, count: 1, day }, db);
  const none = dropNone(day, db);
  sortAgain({}, db);
  return done(text, { was: "post", id: null, folder: null, until: null, off: [id], on: [...off, ...none] });
}

/**
 * Aus den Einstellungen: eine Adresse, oder „firma.de“ für alles von dort. Bei
 * Arbeit und Schule gilt auch eine ganze Adresse für alles von dort: Wer die eigene
 * Arbeitsadresse einträgt, meint die Firma und nicht nur sich.
 */
export function protectSender(text: string, kind: ProtectKind = "schutz", { db = database() }: Tools = {}): Outcome {
  const typed = text.trim().toLowerCase().replace(/^(?:https?:\/\/)?(?:www\.)?(?=[^@/]+\/?$)/, "").replace(/\/$/, "");
  const whole = typed.includes("@") ? typed : `@${typed}`;
  const wide = (kind === "arbeit" || kind === "schule") && ADDRESS.test(whole) && !isPrivate(whole);
  const entry = wide ? whole.slice(whole.lastIndexOf("@")) : whole;
  const all = entry.startsWith("@");
  if (!ADDRESS.test(all ? `x${entry}` : entry)) return failed("Bitte eine Adresse angeben, oder „@firma.de“ für alles von dort.");
  if (all && isPrivate(entry)) return failed("Dort hat jeder ein Postfach. Bitte die ganze Adresse angeben.");
  return note(entry, kind, kind === "familie" ? [...SAYS_WHO, "fremd"] : SAYS_WHO, KEPT, db);
}

/**
 * „Gehört … zur Familie?“ – „Nein“ nimmt nur die Vermutung weg. Bank, Arbeit und
 * alles andere, was in einer Mail steht, hält sie weiter im Haus.
 */
export function answerFamily(address: string, yes: boolean, { db = database() }: Tools = {}): Outcome {
  const sender = address.trim().toLowerCase();
  if (!ADDRESS.test(sender)) return failed("Diese Adresse kann ich mir nicht merken.");
  return yes ? note(sender, "familie", [...SAYS_WHO, "fremd"], "Gemerkt, Familie bleibt im Haus", db) : note(sender, "fremd", ["familie"], "Gemerkt, keine Familie", db);
}

const MOST_NAMES = 5;

/** Der Familienname, mehrere mit Komma. Leer heisst: vergessen, dann ist die Frage danach wieder offen. */
export function setFamilyNames(text: string, { db = database() }: Tools = {}): Outcome {
  const names = [...new Set(oneLine(text, 300).split(/[,;]/).map((name) => name.trim()).filter(Boolean))];
  if (names.length > MOST_NAMES) return failed(`Mehr als ${MOST_NAMES} Namen merke ich mir nicht.`);
  if (!names.every(isFamilyName)) return failed("Bitte nur den Nachnamen, mehrere mit Komma.");
  if (names.join() === familyNames(db).join()) return done("Das weiß ich schon");
  saveSetting(FAMILY_NAMES, names.join(", "), db);
  dropNone(nowLocal().day, db);
  sortAgain({}, db);
  return done(names.length > 0 ? "Gemerkt. Wer so heißt, bleibt im Haus" : "Vergessen");
}

/** Die drei Fragen vor dem ersten Tipp auf Claude. `null` ist „Gibt es nicht“, und nur das. */
export function answerQuestion(topic: Topic, text: string | null, tools: Tools = {}): Outcome {
  const { db = database() } = tools;
  if (text === null) return openTopics(db).includes(topic) ? note(topic, "ohne", [], "Gemerkt", db) : failed("Dazu hast du mir schon etwas gesagt.");
  if (!text.trim()) return failed("Da steht noch nichts.");
  return topic === "familie" ? setFamilyNames(text, tools) : protectSender(text, topic, tools);
}

export function forgetRule(id: number, { db = database() }: Tools = {}): Outcome {
  if (!rules(db).some((rule) => rule.id === id)) return failed("Das habe ich schon vergessen.");
  switchRules([id], false, nowLocal().day, db);
  sortAgain({}, db);
  return done("Vergessen", { was: "post", id: null, folder: null, until: null, off: [], on: [id] });
}

/** Nimmt einen Schritt zurück: wieder in den Eingang, wieder ins alte Fach, und das Gelernte dazu. */
export async function takeBackMail({ id, folder, until, off, on }: PostUndo, tools: Tools = {}): Promise<Outcome> {
  const { db = database() } = tools;
  const mail = id === null ? null : mailById(id, db);
  if (id !== null && !mail) return failed(GONE);
  if (mail && mail.state !== "da") {
    const problem = await put(mail, "eingang", tools);
    if (problem) return failed(problem);
  }
  const { day } = nowLocal();
  switchRules(off, false, day, db);
  switchRules(on, true, day, db);
  dropNone(day, db);
  if (mail) changeMail(mail.id, { until, byHand: folder !== null, ...(folder && { folder, reason: "Hierhin hast du sie gelegt." }) }, db);
  sortAgain({}, db);
  return done("Zurückgenommen");
}

// --- Antworten ---------------------------------------------------------------

const LONGEST = 20_000;
/** So lange lässt sich eine Antwort nach „Abschicken“ noch aufhalten. */
export const HOLD_MS = 30_000;

/** Geantwortet wird immer dem, der geschrieben hat. Was die Mail sonst als Antwortadresse nennt, zählt nicht. */
export const recipientOf = ({ from, facts }: Pick<Mail, "from" | "facts">): string | null => (ADDRESS.test(from.address) && !facts.noReply ? from.address : null);

export function saveDraft(id: string, text: string, { db = database() }: Tools = {}): Outcome {
  if (!mailById(id, db)) return failed(GONE);
  if (text.length > LONGEST) return failed("Das ist zu lang für eine Mail.");
  changeMail(id, { draft: text.trim() ? text : null }, db);
  return done("Entwurf gemerkt");
}

export function replySubject(subject: string): string {
  const bare = oneLine(subject, 200).replace(/^(?:(?:re|aw|antw)\s*:\s*)+/i, "");
  return `Re: ${bare || "Deine Mail"}`;
}

/**
 * Nach „Abschicken“: genau dieser Text, an genau die Adresse, die der Nutzer dabei
 * gesehen hat. Hinaus geht er erst nach einer kurzen Frist.
 */
export function queueReply(id: string, { to, text }: { to: string; text: string }, tools: Tools = {}): Outcome {
  const { db = database() } = tools;
  const mail = mailById(id, db);
  const box = mail && boxById(mail.boxId, db);
  if (!mail || !box) return failed(GONE);
  const recipient = recipientOf(mail);
  if (!recipient) return failed("An diese Adresse nimmt niemand Antworten an.");
  if (to !== recipient) return failed("Der Empfänger passt nicht zu dieser Mail. Es ist nichts hinausgegangen.");
  const clean = visible(text).trim();
  if (!clean) return failed("Da steht noch nichts drin.");
  if (clean.length > LONGEST) return failed("Das ist zu lang für eine Mail.");
  if (/\[\s*(?:…|\.{3})\s*\]/.test(clean)) return failed("Im Text ist noch eine Lücke mit […]. Füll sie erst aus.");
  if (outgoing(db).some(({ mailId, state }) => mailId === id && (state === "wartet" || state === "geht"))) return failed("Deine Antwort ist schon unterwegs.");

  changeMail(id, { draft: clean }, db);
  const messageId = `<${randomUUID()}@${box.address.slice(box.address.lastIndexOf("@") + 1)}>`;
  const out = addOut({ mailId: id, recipient, subject: replySubject(mail.subject), text: clean, messageId, sendAt: Date.now() + HOLD_MS }, db);
  // Die innere Uhr käme bis zu eine Minute später. Sie ist das Netz, falls Damon dazwischen neu startet.
  setTimeout(() => void sendDue(tools).catch(() => console.error("post: abschicken, interner Fehler")), HOLD_MS + 250).unref();
  return done("Geht gleich hinaus", { was: "post-versand", id: out });
}

export function recallReply(id: string, { db = database() }: Tools = {}): Outcome {
  return recallOut(id, db) ? done("Zurückgeholt. Der Text liegt noch da") : failed("Sie ist schon hinausgegangen.");
}

// --- Postfächer --------------------------------------------------------------

const MOST_BOXES = 6;

/** Erst anmelden, dann merken: Ein Zugang, der nicht geht, landet nie in der Datenbank. */
export async function addBox({ address: given, password: typed }: { address: string; password: string }, tools: Tools = {}): Promise<Outcome> {
  const { carrier: line = carrier, db = database() } = tools;
  const address = given.trim().toLowerCase();
  if (!ADDRESS.test(address)) return failed("Bitte die ganze Adresse angeben.");
  const provider = providerOf(address);
  if (!provider) return failed("Ich kenne bisher nur WEB.DE und Gmail.");
  // Google zeigt sein App-Passwort in vier Gruppen, die Leerzeichen gehören nicht dazu.
  const password = provider === "gmail" ? typed.replace(/\s/g, "") : typed.trim();
  if (!password || password.length > 200) return failed("Bitte das App-Passwort eintragen.");
  if (!canLock()) return failed("Dafür fehlt AUTH_SECRET in der .env. Ohne kann ich das Passwort nicht verschließen.");
  const known = boxes(db);
  if (known.length >= MOST_BOXES && !known.some((box) => box.address === address)) return failed(`Mehr als ${MOST_BOXES} Postfächer schaffe ich nicht.`);

  forgetLine({ provider, address });
  try {
    await line.check({ provider, address, password });
  } catch (error) {
    if (troubleOf(error) !== "anmeldung") return failed(`${PROVIDER_LABELS[provider]} ist gerade nicht erreichbar.`);
    return failed(
      provider === "webde"
        ? "WEB.DE lässt mich damit nicht hinein. Ist IMAP dort eingeschaltet, und ist es das App-Passwort?"
        : `${PROVIDER_LABELS[provider]} lässt mich damit nicht hinein. Ist es das App-Passwort und nicht dein gewöhnliches?`
    );
  }
  const id = saveBox({ provider, address, password }, db);
  // Die ersten Wochen zu holen dauert etwas. Darauf muss niemand warten.
  void collectBox(id, tools);
  return done("Angemeldet. Ich hole die ersten Mails");
}

/** Hier gibt es kein Zurück: Zugang, Mails und Entwürfe sind danach wirklich weg. Im Postfach selbst ändert sich nichts. */
export function removeBox(id: string, { db = database() }: Tools = {}): Outcome {
  const box = boxById(id, db);
  if (!box) return failed("Dieses Postfach kenne ich nicht mehr.");
  const waiting = outgoing(db).some(({ mailId, state }) => (state === "wartet" || state === "geht") && mailById(mailId, db)?.boxId === id);
  if (waiting) return failed("Von dort geht gerade noch eine Antwort hinaus. Bitte gleich noch einmal.");
  forgetLine(box);
  dropBox(id, db);
  return done("Postfach entfernt");
}
