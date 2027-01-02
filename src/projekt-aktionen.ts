"use server";

import { revalidatePath } from "next/cache";

import { requireLogin } from "@/lib/auth";
import type { Outcome } from "@/lib/handeln";
import { isProject } from "@/lib/projekte";
import * as tickets from "@/lib/tickets";
import type { Written } from "@/lib/tickets";
import type { TicketFields } from "@/lib/tickets-regeln";

/**
 * Was sich im Projekte-Zimmer tun lässt. Getan wird es in `tickets.ts`, hier
 * stehen Anmeldung und Prüfung der Eingaben. `told` heisst überall: Der Hinweis
 * „kann jeder lesen“ stand vor dem Tipp da.
 */

const str = (value: unknown) => (typeof value === "string" ? value : "");
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

async function act<T extends Outcome>(run: () => T | Promise<T>): Promise<T> {
  await requireLogin();
  const outcome = await run();
  revalidatePath("/", "layout");
  return outcome;
}

/** `project`: Der Satz fiel vor dem Schirm dieses Projekts. */
export async function writeTicket(said: string, project: string | null = null): Promise<Written> {
  return act(() => tickets.write(str(said), {}, isProject(project) ? project : null));
}

export async function changeTicket(id: string, fields: TicketFields): Promise<Outcome> {
  return act(() => tickets.change(str(id), fields ?? {}));
}

export async function discardTicket(id: string): Promise<Outcome> {
  return act(() => tickets.discard(str(id)));
}

export async function restoreTicket(id: string): Promise<Outcome> {
  return act(() => tickets.restore(str(id)));
}

export async function restTicket(id: string): Promise<Outcome> {
  return act(() => tickets.rest(str(id)));
}

/** Gibt frei und schickt ab, auch mehrere auf einmal. */
export async function releaseTickets(ids: string[], told: boolean): Promise<Outcome> {
  return act(() => tickets.release(strings(ids), { told: told === true }));
}

export async function answerTicket(id: string, text: string, told: boolean): Promise<Outcome> {
  return act(() => tickets.answer(str(id), str(text), { told: told === true }));
}

export async function reworkTicket(id: string, text: string, told: boolean): Promise<Outcome> {
  return act(() => tickets.rework(str(id), str(text), { told: told === true }));
}

export async function retryTicket(id: string, told: boolean): Promise<Outcome> {
  return act(() => tickets.retry(str(id), { told: told === true }));
}

/** Das OK nach dem Test, immer nur für ein Ticket. `live`: Auf dem Knopf stand „online stellen“. */
export async function acceptTicket(id: string, live: boolean): Promise<Outcome> {
  return act(() => tickets.accept(str(id), { live: live === true }));
}

/** Schreibt ein neues Ticket, das dieses zurücknimmt. Hinaus geht damit noch nichts. */
export async function undoTicket(id: string): Promise<Written> {
  return act(() => tickets.undo(str(id)));
}

/** Hält auf, was noch nicht draussen ist. */
export async function recallTicket(id: string): Promise<Outcome> {
  return act(() => tickets.recall(str(id)));
}

/** Sieht nach, was von Claude zurück ist. Aufgefrischt wird nur, wenn sich etwas geändert hat. */
export async function tendTickets(): Promise<void> {
  await requireLogin();
  if (await tickets.tend()) revalidatePath("/", "layout");
}
