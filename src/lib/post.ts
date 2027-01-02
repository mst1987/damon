import "server-only";

import type { DatabaseSync } from "node:sqlite";

import { hasClaude } from "@/lib/claude";
import { database } from "@/lib/db";
import {
  allMails, boxById, boxes, changeMail, house, mailById, openTopics, outgoing, rules, shieldFor, sortAgain,
  type BoxState, type Mail, type OutState, type Rule, type Whereabouts,
} from "@/lib/post-ablage";
import { PROVIDER_LABELS } from "@/lib/post-anbieter";
import type { Topic } from "@/lib/post-fragen";
import { recipientOf, TROUBLES } from "@/lib/post-handeln";
import { accessOf } from "@/lib/post-holen";
import { formatAmount, taskIdea, type Attachment, type Folder, type TaskIdea, type Unsubscribe } from "@/lib/post-regeln";
import { contentShield, shieldOf, type Checkable, type House, type Shield } from "@/lib/post-schutz";
import { readMail, type Piece } from "@/lib/post-text";
import { carrier, troubleOf, type Carrier } from "@/lib/post-verbindung";
import { nowLocal } from "@/lib/zeit";

/**
 * Was das Zimmer für die Post zu sehen bekommt. Nur für den angemeldeten Browser:
 * Nichts hiervon gehört in `heute.ts`, ins Gespräch, in Hinweise oder in die
 * Claude-App. `post.test.ts` passt darauf auf.
 */

export type PostBox = {
  id: string;
  label: string;
  address: string;
  state: BoxState;
  /** Ein ruhiger Satz, wenn etwas klemmt. */
  trouble: string | null;
  /** Zuletzt nachgesehen, in Millisekunden. */
  checkedAt: number | null;
};

export type PostCard = {
  id: string;
  boxId: string;
  from: { name: string; address: string };
  subject: string;
  excerpt: string;
  day: string;
  time: string;
  folder: Folder;
  /** Damons Grund für das Fach, ein Satz. */
  reason: string;
  /** Der Nutzer hat sie selbst dorthin gelegt. */
  byHand: boolean;
  seen: boolean;
  answered: boolean;
  /** Geht nie an Claude, und warum. Mit `ask` ist es nur eine Vermutung: „Gehört … zur Familie?“, beantwortet mit `answerFamily`. */
  shield: Shield | null;
  /** Name und Adresse passen nicht zusammen. */
  warning: string | null;
  amount: string | null;
  due: string | null;
  appointment: { day: string; time: string | null } | null;
  attachments: number;
  hasDraft: boolean;
  /** Es gibt schon eine Aufgabe daraus. */
  hasTask: boolean;
  /** „2027-01-05 07:00“, wenn sie später wiederkommen soll. */
  until: string | null;
  state: Whereabouts;
};

export type PostOut = {
  id: string;
  mailId: string;
  to: string;
  state: OutState;
  /** Ab dann geht sie hinaus, in Millisekunden. Bis dahin lässt sie sich zurückholen. */
  sendAt: number;
  trouble: string | null;
};

/** „Gehört … zur Familie?“ */
export type FamilyQuestion = {
  address: string;
  /** Leer, wenn die Mail zu dieser Adresse keinen Namen nennt. */
  name: string;
  /** Die neueste Mail von dort. */
  mailId: string;
};

export type PostState = {
  boxes: PostBox[];
  /** Was jetzt ansteht, das Neueste zuerst. */
  mails: PostCard[];
  /** Kommt später wieder. */
  later: PostCard[];
  /** Zuletzt weggelegt, zum Zurückholen. */
  recent: PostCard[];
  outgoing: PostOut[];
  /** Private Absender, zu denen er noch nichts gesagt hat, jeder genau einmal. Verteiler und Automaten fragt Damon hier nicht ab. */
  family: FamilyQuestion[];
  /** Was er vor dem ersten Tipp auf Claude noch sagen muss, siehe `post-fragen.ts`. Solange etwas darin steht, sperrt der Server jede Mail. */
  open: Topic[];
  /** Ohne Schlüssel gibt es „Antwort vorschlagen“ und „Zusammenfassen“ nicht. */
  claude: boolean;
  now: { day: string; time: string };
};

const BOX_TROUBLE: Record<BoxState, string | null> = {
  neu: null,
  ok: null,
  anmeldung: "Die Anmeldung klappt nicht mehr. Bitte das App-Passwort neu eintragen.",
  netz: "Gerade nicht erreichbar. Ich versuche es weiter.",
  schluessel: "Ich kann das gespeicherte Passwort nicht mehr öffnen. Bitte neu eintragen.",
};

const toCard = (mail: Mail, home: House, now: string): PostCard => ({
  id: mail.id,
  boxId: mail.boxId,
  from: mail.from,
  subject: mail.subject,
  excerpt: mail.excerpt,
  day: mail.day,
  time: mail.time,
  folder: mail.folder,
  reason: mail.until && mail.until <= now ? "Du wolltest sie jetzt wieder sehen." : mail.reason,
  byHand: mail.byHand,
  seen: mail.seen,
  answered: mail.answered,
  shield: shieldFor(mail, home),
  warning: mail.facts.warning,
  amount: mail.facts.amount === null ? null : formatAmount(mail.facts.amount),
  due: mail.facts.due,
  appointment: mail.facts.appointment,
  attachments: mail.facts.attachments.length,
  hasDraft: mail.draft !== null,
  hasTask: mail.taskId !== null,
  until: mail.until,
  state: mail.state,
});

export const postBoxes = (db: DatabaseSync = database()): PostBox[] =>
  boxes(db).map(({ id, provider, address, state, checkedAt }) => ({ id, label: PROVIDER_LABELS[provider], address, state, trouble: BOX_TROUBLE[state] ?? null, checkedAt }));

export const learned = (db: DatabaseSync = database()): Rule[] => rules(db);

const OUT_TROUBLE: Record<OutState, string | null> = {
  wartet: null,
  geht: null,
  anmeldung: `${TROUBLES.anmeldung} Die Antwort ist nicht hinausgegangen.`,
  netz: `${TROUBLES.netz} Die Antwort ist nicht hinausgegangen.`,
  abgelehnt: TROUBLES.abgelehnt,
  unklar: TROUBLES.unklar,
};

function familyQuestions(mails: readonly Mail[], home: House): FamilyQuestion[] {
  const found = new Map<string, FamilyQuestion>();
  for (const mail of mails) {
    const address = mail.state === "da" && !mail.facts.bulk && !mail.facts.noReply ? shieldFor(mail, home)?.ask : undefined;
    if (address && !found.has(address)) found.set(address, { address, name: mail.from.address === address ? mail.from.name : "", mailId: mail.id });
  }
  return [...found.values()];
}

/** Der ganze Stand für das Zimmer. Fragt nur die eigene Datenbank und ist deshalb sofort da. */
export function loadPost(db: DatabaseSync = database()): PostState {
  const now = nowLocal();
  const moment = `${now.day} ${now.time}`;
  const home = house(db);
  const all = allMails(db);
  const cards = all.map((mail) => ({ card: toCard(mail, home, moment), settledDay: mail.settledDay ?? "" }));
  const here = cards.flatMap(({ card }) => (card.state === "da" ? [card] : []));
  const waits = ({ until }: PostCard) => until !== null && until > moment;
  return {
    boxes: postBoxes(db),
    mails: here.filter((card) => !waits(card)),
    later: here.filter(waits).sort((a, b) => a.until!.localeCompare(b.until!)),
    recent: cards.filter(({ card }) => card.state !== "da").sort((a, b) => b.settledDay.localeCompare(a.settledDay)).slice(0, 50).map(({ card }) => card),
    outgoing: outgoing(db).map(({ id, mailId, recipient, state, sendAt }) => ({ id, mailId, to: recipient, state, sendAt, trouble: OUT_TROUBLE[state] ?? null })),
    family: familyQuestions(all, home),
    open: openTopics(db),
    claude: hasClaude(),
    now,
  };
}

export type PostLetter = PostCard & {
  /** Nur Text. Ein Stück mit `href` ist ein Link; `host` ist, wohin er wirklich führt, und `misleading`, wenn sein Text etwas anderes behauptet. */
  body: Piece[];
  /** Der alte Verlauf darunter. */
  older: Piece[];
  /** Zu lang, es fehlt etwas. Ganz steht sie nur im Postfach. */
  cut: boolean;
  files: Attachment[];
  /** Nur ein Vorschlag: zeigen, wohin es geht, und den Nutzer selbst tippen lassen. */
  unsubscribe: Unsubscribe | null;
  /** Dorthin geht eine Antwort, sichtbar über dem Textfeld. `null`: Dort liest niemand. */
  replyTo: string | null;
  /** Die Mail bittet um Antworten an eine andere Adresse. Damon schreibt trotzdem dem Absender. */
  otherReply: string | null;
  draft: string | null;
  /** Vorbelegung für „Aufgabe daraus“. Der Nutzer bestätigt den Titel, denn Aufgaben kann Claude lesen. */
  task: TaskIdea;
  /** Ob „Antwort vorschlagen“ und „Zusammenfassen“ zu sehen sind. Entschieden wird beim Tipp noch einmal, und vor dem ersten kommen die Fragen aus `PostState.open`. */
  claude: boolean;
};

const LONGEST = 40_000;

function limit(pieces: readonly Piece[]): { kept: Piece[]; cut: boolean } {
  const kept: Piece[] = [];
  let room = LONGEST;
  for (const piece of pieces) {
    if (room <= 0) return { kept, cut: true };
    kept.push(piece.text.length > room ? { ...piece, text: `${piece.text.slice(0, room)}…` } : piece);
    room -= piece.text.length;
  }
  return { kept, cut: room < 0 };
}

/** Öffnet eine Mail. Der Text kommt dafür frisch aus dem Postfach und wird nicht gespeichert; gelesen heisst sie dort danach nicht. */
export async function openLetter(id: string, { carrier: line = carrier, db = database() }: { carrier?: Carrier; db?: DatabaseSync } = {}): Promise<{ ok: true; letter: PostLetter } | { ok: false; error: string }> {
  const mail = mailById(id, db);
  const box = mail && boxById(mail.boxId, db);
  if (!mail || !box) return { ok: false, error: "Diese Mail habe ich nicht mehr." };
  try {
    const content = readMail(await line.body(accessOf(box), mail), mail.subject);
    const files = mail.facts.attachments;
    const whole: Checkable = { from: mail.from, replyTo: mail.replyTo, subject: mail.subject, text: content.all, hosts: content.hosts, attachments: files.map(({ name }) => name), complete: content.complete };
    const found = contentShield(whole);
    changeMail(id, { seen: true, ...(found && !mail.shield && { shield: found.kind }) }, db);
    if (found && !mail.shield) sortAgain({ id }, db);
    const now = nowLocal();
    const home = house(db);
    const card = toCard(mailById(id, db) ?? mail, home, `${now.day} ${now.time}`);
    // Mit dem ganzen Text sieht er mehr, etwa wer in einer Weiterleitung schreibt.
    const shield = card.shield && !card.shield.ask ? card.shield : (shieldOf(whole, home) ?? card.shield);
    const body = limit(content.fresh);
    const older = limit(content.old);
    return {
      ok: true,
      letter: {
        ...card,
        shield,
        body: body.kept,
        older: older.kept,
        cut: body.cut || older.cut || !content.complete,
        files,
        unsubscribe: mail.facts.unsubscribe,
        replyTo: recipientOf(mail),
        otherReply: mail.replyTo,
        draft: mail.draft,
        task: taskIdea({ facts: mail.facts, subject: mail.subject, from: mail.from.name || mail.from.address }, shield !== null || openTopics(db).length > 0, now.day),
        claude: hasClaude() && shield === null && body.kept.length > 0,
      },
    };
  } catch (error) {
    return { ok: false, error: TROUBLES[troubleOf(error)] };
  }
}
