import { PROJECT_IDS, type ProjectId } from "@/lib/projekte";
import type { Board } from "@/lib/tickets";
import { ageText, isAway, missingFor, stateName, waitsForYou, type Ticket, type TicketState } from "@/lib/tickets-regeln";
import type { Now } from "@/lib/zeit";
import type { WorkProject, WorkScene, WorkSign } from "@/wohnung/werktisch";

/** Was im Projektzimmer wo steht: auf den Schirmen, in der Liste, im Eingabefeld. Alles hier ist rein. */

/** Ein Ticket, bei dem das Projekt noch fehlt, liegt bei Damon, bis klar ist, wohin es gehört. */
export const homeOf = ({ project }: Pick<Ticket, "project">): ProjectId => project ?? "damon";
export const ticketsIn = ({ tickets }: Pick<Board, "tickets">, id: ProjectId) => tickets.filter((ticket) => homeOf(ticket) === id);

const SIGNS: Partial<Record<TicketState, WorkSign>> = { entwurf: "entwurf", frage: "frage", testen: "testen", gescheitert: "kaputt", haengt: "kaputt" };
/** Das gelbe Zeichen: nur, wenn der Nutzer dran ist. */
export const signOf = (ticket: Ticket, today: string): WorkSign | null => (waitsForYou(ticket, today) ? SIGNS[ticket.state]! : null);

export type Group = { name: string; kind: "du" | "weg" | "liegt" | "fertig"; list: Ticket[] };
/** Die Liste neben dem Ticket. Was leer ist, fehlt. */
export function groupsOf(board: Board, id: ProjectId): Group[] {
  const { now: { day } } = board, all = ticketsIn(board, id);
  return ([
    { name: "Wartet auf dich", kind: "du", list: all.filter((ticket) => waitsForYou(ticket, day)) },
    { name: "Bei Claude", kind: "weg", list: all.filter(isAway) },
    { name: "Liegt", kind: "liegt", list: all.filter((ticket) => !waitsForYou(ticket, day) && !isAway(ticket) && ticket.state !== "drin") },
    { name: "Fertig", kind: "fertig", list: all.filter(({ state }) => state === "drin") },
  ] satisfies Group[]).filter(({ list }) => list.length > 0);
}
export const waitsIn = (board: Board, id: ProjectId) => ticketsIn(board, id).filter((ticket) => waitsForYou(ticket, board.now.day)).length;
/** Was zuerst offen liegt: das oberste, auch wenn gerade nichts wartet. */
export const shownIn = (board: Board, id: ProjectId, picked: string | undefined): Ticket | null => { const all = ticketsIn(board, id); return all.find((ticket) => ticket.id === picked) ?? all[0] ?? null; };
/** Damit fängt man an: das erste Projekt, in dem etwas wartet. */
export const startOf = (board: Board): ProjectId => PROJECT_IDS.find((id) => waitsIn(board, id) > 0) ?? PROJECT_IDS[0];
/** Die zwei anderen, in der Reihenfolge der schmalen Schirme. */
export const beside = (active: ProjectId): ProjectId[] => PROJECT_IDS.filter((id) => id !== active);

const ROWS = { du: "du", weg: "weg", liegt: "fertig", fertig: "fertig" } as const;
/** Was die Wohnung auf ihre gezeichneten Schirme malt. */
export function sceneFrom(board: Board, active: ProjectId, picked: string | undefined, { open, covers }: Pick<WorkScene, "open" | "covers">): WorkScene {
  const projects = PROJECT_IDS.map((id): WorkProject => {
    // Auf den schmalen steht nur, was noch offen ist. Der grosse zeigt dasselbe Ticket wie aus der Nähe.
    const shown = shownIn(board, id, id === active ? picked : undefined), next = shown && (id === active || shown.state !== "drin") ? shown : null;
    return { id, waits: waitsIn(board, id), next: next && { title: next.title, state: stateName(next), sign: signOf(next, board.now.day) }, rows: groupsOf(board, id).flatMap(({ kind, list }) => list.map(() => ROWS[kind])) };
  });
  return { projects, active, open, covers };
}

/** Die Zeile über dem Titel: wie es gerade steht, ehrlich. „Online“ erst, wenn es so weit ist. */
export function headOf(ticket: Ticket, now: Now): string {
  const { state, live, stoppable, since } = ticket, age = ageText(since, now), ago = age === "eben" ? "gerade eben" : `seit ${age.replace("Tage", "Tagen")}`;
  switch (state) {
    case "entwurf": return missingFor(ticket) ? "Da fehlt noch etwas" : "Wartet auf deine Freigabe";
    case "wartet": return "Steht an, bis Claude wieder etwas annimmt";
    case "abgeschickt": return "Ist abgeschickt, Claude fängt gleich an";
    case "arbeit": return `Claude arbeitet daran, ${ago}`;
    case "frage": return "Claude fragt etwas";
    case "testen": return "Fertig zum Testen";
    case "gescheitert": return "Ging nicht";
    case "haengt": return live ? "Ging nicht online" : "Ließ sich nicht übernehmen";
    case "uebergabe": return stoppable ? (live ? "Geht gleich online" : "Wird gleich übernommen") : live ? "Ist unterwegs und gleich online" : "Wird gerade übernommen";
    default: return `${live ? "Online" : "Übernommen, noch nicht online"}, ${ago}`;
  }
}

/** Was mit dem geschieht, was man unten eintippt. `hinaus`: Es geht an Claude, dann steht darüber, wer es lesen kann. */
export type Typing = { does: "neu" | "antwort" | "nacharbeit" | "dazu"; hint: string; hinaus: boolean };
export function typingFor(ticket: Ticket | null): Typing {
  switch (ticket?.state) {
    case "frage": return { does: "antwort", hint: "Deine Antwort an Claude", hinaus: true };
    case "testen": return { does: "nacharbeit", hint: "Was fehlt noch?", hinaus: true };
    case "haengt": return { does: "nacharbeit", hint: "Was soll Claude anders machen?", hinaus: true };
    case "entwurf": return { does: "dazu", hint: "Noch etwas dazu?", hinaus: false };
    case "gescheitert": return { does: "dazu", hint: "Was soll Claude anders machen?", hinaus: false };
    default: return { does: "neu", hint: "Was soll anders werden?", hinaus: false };
  }
}
/** Hängt einen Satz an, mit Punkt. */
export const withMore = (what: string, more: string) => `${what.trim()}${/[.!?…]$/.test(what.trim()) ? "" : "."} ${more.trim()}${/[.!?…]$/.test(more.trim()) ? "" : "."}`;

/** Was seit dem letzten Mal von Claude zurück oder fertig ist. */
export const cameBack = (before: Board, after: Board): Ticket[] => after.tickets.filter((ticket) => !isAway(ticket) && ticket.state !== "entwurf" && before.tickets.some((old) => old.id === ticket.id && isAway(old)));
export const backText = ({ state, title, live }: Ticket): string => `„${title}“ ${state === "frage" ? "ist zurück, Claude fragt etwas." : state === "testen" ? "ist fertig zum Testen." : state === "drin" ? (live ? "ist online." : "ist übernommen, aber noch nicht online.") : state === "haengt" ? (live ? "ging nicht online." : "ließ sich nicht übernehmen.") : "ging leider nicht."}`;
