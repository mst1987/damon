import type { Checked } from "@/lib/eingabe";
import { isProject, projectIn, PROJECTS, type ProjectId } from "@/lib/projekte";
import type { Now } from "@/lib/zeit";

/**
 * Was ein Ticket ist und in welcher Reihenfolge es geschieht. Ohne Datenbank und
 * ohne Netz, damit auch die Oberfläche damit rechnen kann (`components/projekte/`).
 *
 * Der Weg: Entwurf, freigeben, abschicken, Claude arbeitet, er fragt oder ist
 * fertig, testen, OK. Ohne einen Tipp des Nutzers geht nichts hinaus, und ohne
 * sein OK kommt nichts ins Projekt. Je nach Projekt geht es mit dem OK auch
 * gleich online (`goesOnline`), deshalb gibt es das OK nur einzeln, nach dem Test.
 */

/**
 * `wartet`: freigegeben, aber noch nicht draußen, weil gerade kein Platz oder kein Netz ist.
 * Nach dem OK: `uebergabe`, solange es läuft, dann `drin`, oder `haengt`, wenn das nicht ging.
 */
export type TicketState = "entwurf" | "wartet" | "abgeschickt" | "arbeit" | "frage" | "testen" | "gescheitert" | "uebergabe" | "drin" | "haengt";
type AfterOk = "uebergabe" | "drin" | "haengt";

const STATE_NAMES: Record<Exclude<TicketState, AfterOk>, string> = {
  entwurf: "Freigeben",
  wartet: "steht an",
  abgeschickt: "abgeschickt",
  arbeit: "bei Claude",
  frage: "Frage",
  testen: "Testen",
  gescheitert: "Ging nicht",
};
const AFTER_OK: Record<AfterOk, { kept: string; live: string }> = {
  uebergabe: { kept: "wird übernommen", live: "geht online" },
  drin: { kept: "übernommen", live: "ist online" },
  haengt: { kept: "Nicht übernommen", live: "Ging nicht online" },
};

/** So steht es auf dem Zettel. Was auf den Nutzer wartet, sagt ihm, was er tun soll. „Online“ steht nur da, wo es stimmt. */
export const stateName = ({ state, live }: Pick<Ticket, "state" | "live">): string =>
  state === "uebergabe" || state === "drin" || state === "haengt" ? AFTER_OK[state][live ? "live" : "kept"] : STATE_NAMES[state];

export const SIZES = ["klein", "mittel", "groß"] as const;
export type Size = (typeof SIZES)[number];
const isSize = (value: unknown): value is Size => SIZES.includes(value as Size);

export type TicketFields = { project: ProjectId | null; title: string; what: string; /** Fertig, wenn … */ done: string[]; size: Size };

/** Eine Zeile im Gespräch zu einem Ticket, mit Zeit wie in `since`. */
export type LogLine = { at: string; by: "du" | "damon" | "claude"; text: string };
/** Was sich an einer Stelle geändert hat, in Worten. Schickt Claude die Zeilen mit, auch im Code. */
export type Change = { place: string; before: string[]; after: string[]; code: { sign: "-" | "+"; text: string }[] };

export type Ticket = TicketFields & {
  id: string;
  state: TicketState;
  /** Seit wann es so steht, "2027-01-07 14:30". */
  since: string;
  /** Was Claude wissen will, und was er zur Auswahl stellt. */
  question: string | null;
  choices: string[];
  /** Warum es nicht ging. */
  reason: string | null;
  /** Wo man es ausprobieren kann. */
  link: string | null;
  /** Bis zu diesem Tag soll es ruhig liegen. */
  until: string | null;
  /** Hiess das OK auch „online stellen“? Gilt erst ab dem OK. */
  live: boolean;
  /** Liegt es noch hier und lässt sich aufhalten? */
  stoppable: boolean;
  /** Was dazu gesagt wurde und geschehen ist, das Älteste zuerst. */
  log: LogLine[];
  /** Was Claude geändert hat. Leer, solange er nichts dazu geschickt hat. */
  changes: Change[];
};

export type LetterKind = "ticket" | "antwort" | "nacharbeit" | "nochmal" | "uebernehmen";
/** Was hinausgeht, und aus welchem Stand heraus. */
export const LETTERS: Record<LetterKind, readonly TicketState[]> = {
  ticket: ["entwurf"],
  antwort: ["frage"],
  nacharbeit: ["testen", "haengt"],
  nochmal: ["gescheitert"],
  uebernehmen: ["testen", "haengt"],
};

// --- Ordnen ------------------------------------------------------------------

const YOURS: readonly TicketState[] = ["haengt", "testen", "frage", "gescheitert", "entwurf"];
const AWAY: readonly TicketState[] = ["uebergabe", "arbeit", "abgeschickt", "wartet"];
const ORDER: readonly TicketState[] = [...YOURS, ...AWAY, "drin"];

type Standing = Pick<Ticket, "state" | "until">;
export const waitsForYou = ({ state, until }: Standing, today: string) => YOURS.includes(state) && (until === null || until <= today);
/** Bei Claude oder auf dem Weg ins Projekt: Gerade ist nichts zu tun. */
export const isAway = ({ state }: Pick<Ticket, "state">) => AWAY.includes(state);

/** Zuerst, was auf den Nutzer wartet, darin das Neueste. Was er liegen lässt, kommt nach allem Offenen. */
export function inOrder<T extends Pick<Ticket, "state" | "until" | "since">>(tickets: readonly T[], today: string): T[] {
  const rank = (ticket: T) => (YOURS.includes(ticket.state) && !waitsForYou(ticket, today) ? ORDER.length - 1.5 : ORDER.indexOf(ticket.state));
  return [...tickets].sort((a, b) => rank(a) - rank(b) || b.since.localeCompare(a.since));
}

export function countTickets(tickets: readonly Standing[], today: string) {
  return {
    yours: tickets.filter((ticket) => waitsForYou(ticket, today)).length,
    away: tickets.filter(isAway).length,
    done: tickets.filter(({ state }) => state === "drin").length,
  };
}

/** "eben", "12 Min.", "2 Std.", "3 Tage", "2 Wochen" */
export function ageText(since: string, { day, time }: Now): string {
  const minutes = Math.round((Date.parse(`${day}T${time}Z`) - Date.parse(`${since.replace(" ", "T")}Z`)) / 60_000);
  if (minutes < 2) return "eben";
  if (minutes < 60) return `${minutes} Min.`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} Std.`;
  const days = Math.floor(minutes / 1440);
  if (days < 14) return days === 1 ? "1 Tag" : `${days} Tage`;
  return `${Math.floor(days / 7)} Wochen`;
}

// --- Aufschreiben ------------------------------------------------------------

export const MAX_TITLE = 90;
export const MAX_WHAT = 1500;
const MAX_DONE = 8;
const MAX_LINE = 160;

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Aus einem gesagten Satz wird ein Entwurf. Er steht dann schon da, auch wenn man nicht weiterschreibt. */
export function draftFrom(said: string): TicketFields | null {
  const text = upper(said.trim().replace(/^(?:hey |hallo )?damon\s*[,:!]\s*/i, "").replace(/\s+/g, " ").slice(0, MAX_WHAT));
  if (!text) return null;
  // Der erste Satz ist der Titel. Ist er zu lang, endet er nach einem ganzen Wort.
  const [first] = text.split(/(?<=[.!?])\s/);
  const short = first.replace(/[.!]+$/, "");
  const title = short.length <= 70 ? short : `${short.slice(0, 68).replace(/\s+\S*$/, "")} …`;
  return { project: projectIn(text), title: title || text.slice(0, 70), what: /[.!?]$/.test(text) ? text : `${text}.`, done: [], size: "klein" };
}

/** Eine Zeile je Punkt. Striche und Nummern davor braucht es nicht, und doppelt steht nichts. */
export const linesOf = (text: string): string[] =>
  [...new Set(text.split(/\r?\n/).map((line) => upper(line.replace(/^\s*(?:[-–•*]|\d+[.)])\s*/, "").trim())).filter(Boolean))];

const clean = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function checkTicket(input: { project?: unknown; title?: unknown; what?: unknown; done?: unknown; size?: unknown }): Checked<TicketFields> {
  const title = clean(input?.title).replace(/\s+/g, " ");
  const what = clean(input?.what);
  const done = linesOf(Array.isArray(input?.done) ? input.done.filter((line) => typeof line === "string").join("\n") : clean(input?.done));
  const project = input?.project || null;
  if (!title) return { ok: false, error: "Gib dem Ticket einen kurzen Titel." };
  if (title.length > MAX_TITLE) return { ok: false, error: `Der Titel ist zu lang, bitte höchstens ${MAX_TITLE} Zeichen.` };
  if (what.length > MAX_WHAT) return { ok: false, error: "Das ist zu viel für ein Ticket. Mach lieber zwei daraus." };
  if (done.length > MAX_DONE) return { ok: false, error: `Mehr als ${MAX_DONE} Punkte sind zu viel. Mach lieber zwei Tickets daraus.` };
  if (done.some((line) => line.length > MAX_LINE)) return { ok: false, error: "Ein Punkt ist zu lang. Schreib ihn kürzer." };
  if (project !== null && !isProject(project)) return { ok: false, error: "Dieses Projekt kenne ich nicht." };
  if (!isSize(input.size)) return { ok: false, error: "Diese Größe gibt es nicht." };
  return { ok: true, value: { project, title, what: what || title, done, size: input.size } };
}

/** Was noch fehlt, bevor es zu Claude darf, als Satz von Damon. */
export function missingFor({ project, done }: Pick<TicketFields, "project" | "done">): string | null {
  if (!project) return "Für welches Projekt ist das?";
  return done.length === 0 ? "Woran sehen wir, dass es fertig ist?" : null;
}

/** Ist es schon unterwegs oder drin, lässt es sich nicht mehr aufhalten. Dann hilft nur ein neues Ticket, das es zurücknimmt. */
export const canUndo = ({ state, stoppable }: Pick<Ticket, "state" | "stoppable">) => state === "drin" || (state === "uebergabe" && !stoppable);

export function undoDraft({ project, title, size }: Pick<Ticket, "project" | "title" | "size">): TicketFields {
  const named = `Rückgängig: ${title}`;
  return {
    project,
    size,
    title: named.length <= MAX_TITLE ? named : `${named.slice(0, MAX_TITLE - 2).trimEnd()} …`,
    what: `„${title}“ soll wieder so sein wie vorher.`,
    done: ["Es ist wieder wie vorher", "Alles andere ist unverändert"],
  };
}

// --- Öffentlich oder nicht ---------------------------------------------------

/** Wie viele davon danach jeder lesen kann. Ohne Projekt zählt es mit, zur Sicherheit. */
export const readableByAll = (tickets: readonly Pick<Ticket, "project">[]) => tickets.filter(({ project }) => project === null || PROJECTS[project].public).length;
