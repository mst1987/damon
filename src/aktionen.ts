"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { parseArticles } from "@/lib/artikel";
import * as aufgaben from "@/lib/aufgaben";
import { carryOut } from "@/lib/auftrag";
import { requireLogin } from "@/lib/auth";
import { hasClaude } from "@/lib/claude";
import { checkRoutine, checkTask } from "@/lib/eingabe";
import { describeError } from "@/lib/gespraech";
import * as handeln from "@/lib/handeln";
import type { Outcome } from "@/lib/handeln";
import { loadToday } from "@/lib/heute";
import { findIdeas, switchIdeas } from "@/lib/ideen";
import { removeSubscription, saveSubscription, sendPush, type Subscription } from "@/lib/push";
import {
  createSession,
  createThrottle,
  passwordMatches,
  SESSION_COOKIE,
  SESSION_DAYS,
  sessionEnv,
} from "@/lib/sitzung";
import { parseFrequency } from "@/lib/vorschlag";
import { switchCard, switchMealHint } from "@/lib/wecker";
import { isDay } from "@/lib/zeit";
import { savePaperChoice } from "@/lib/zeitung-wahl";
import { revokeClient } from "@/lib/zugang";
import { parseUndo } from "@/lib/zurueck";
import type { Said } from "@/wohnung/vertrag";

/**
 * Was die Oberfläche auslösen kann. Getan wird es in `handeln.ts`; hier stehen
 * Anmeldung, Prüfung der Eingaben und das Auffrischen der Seiten.
 *
 * Jede Action beginnt mit `requireLogin` – selbst oder über `act`.
 */

export type FormState = { error?: string };

const throttle = createThrottle();
const refresh = () => revalidatePath("/", "layout");
/** Argumente kommen aus dem Browser, der Typ ist dort nur ein Versprechen. */
const str = (value: unknown) => (typeof value === "string" ? value : "");
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

async function act(run: () => Outcome | Promise<Outcome>): Promise<Outcome> {
  await requireLogin();
  const outcome = await run();
  refresh();
  return outcome;
}

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const env = sessionEnv();
  if (!env) return { error: "Damon ist noch nicht eingerichtet: DAMON_PASSWORT oder AUTH_SECRET fehlt." };
  if (throttle.blocked()) return { error: "Zu viele Versuche. Bitte in fünf Minuten noch einmal." };
  if (!(await passwordMatches(str(form.get("passwort")), env))) {
    throttle.fail();
    return { error: "Das Passwort stimmt nicht." };
  }

  (await cookies()).set(SESSION_COOKIE, await createSession(env), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.UNSICHERES_COOKIE !== "1",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  // Nur zurück zu einer eigenen Seite, nie zu einer fremden Adresse.
  const next = str(form.get("weiter"));
  redirect(/^\/(?![/\\])/.test(next) ? next : "/");
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// --- Wohnung -----------------------------------------------------------------

/** Alles, was die Wohnung auslöst. Geprüft und verteilt wird es in `auftrag.ts`. */
export async function runCall(call: unknown): Promise<Said> {
  await requireLogin();
  const said = await carryOut(call);
  refresh();
  return said;
}

// --- Aufgaben ----------------------------------------------------------------

type TaskFields = { title: string; day: string; time: string };

export async function createTask(fields: TaskFields): Promise<Outcome> {
  return act(() => {
    const checked = checkTask(fields);
    return checked.ok ? handeln.create(checked.value) : checked;
  });
}

export async function editTask(id: string, fields: TaskFields): Promise<Outcome> {
  return act(() => {
    const checked = checkTask(fields);
    return checked.ok ? handeln.edit(str(id), checked.value) : checked;
  });
}

export async function completeTask(source: string, id: string): Promise<Outcome> {
  return act(() => handeln.complete(str(source), str(id)));
}

export async function reopenTask(source: string, id: string): Promise<Outcome> {
  return act(() => handeln.reopen(str(source), str(id)));
}

export async function laterTask(source: string, id: string, minutes = 15): Promise<Outcome> {
  return act(() => handeln.later(str(source), str(id), Math.min(Math.max(Number(minutes) || 15, 5), 600)));
}

export async function scheduleTask(source: string, id: string, time: string): Promise<Outcome> {
  return act(() => handeln.schedule(str(source), str(id), str(time)));
}

export async function moveTask(source: string, id: string, day: string): Promise<Outcome> {
  return act(() =>
    isDay(str(day)) ? handeln.move(str(source), str(id), day) : { ok: false, error: "Diesen Tag gibt es nicht." }
  );
}

export async function skipTask(source: string, id: string): Promise<Outcome> {
  return act(() => handeln.skip(str(source), str(id)));
}

export async function closeDay(closed: boolean): Promise<Outcome> {
  return act(() => handeln.closeDay(closed === true));
}

/** Nimmt den letzten Schritt zurück. */
export async function takeBack(undo: unknown): Promise<Outcome> {
  return act(() => {
    const checked = parseUndo(undo);
    return checked ? handeln.takeBack(checked) : { ok: false, error: "Das lässt sich nicht mehr zurücknehmen." };
  });
}

// --- Routinen ----------------------------------------------------------------

export async function addRoutine(fields: { title: string; days: string; time: string }): Promise<Outcome> {
  return act(() => {
    const checked = checkRoutine(fields);
    return checked.ok ? handeln.startRoutine(checked.value) : checked;
  });
}

export async function stopRoutine(id: string): Promise<Outcome> {
  return act(() => handeln.endRoutine(str(id)));
}

// --- Einkauf -----------------------------------------------------------------

export async function addArticles(text: string): Promise<Outcome> {
  return act(() => handeln.addArticles(parseArticles(str(text).slice(0, 2000))));
}

export async function moveArticles(ids: string[], cart: boolean): Promise<Outcome> {
  return act(() => handeln.moveArticles(strings(ids), cart === true));
}

export async function removeArticles(ids: string[]): Promise<Outcome> {
  return act(() => handeln.removeArticles(strings(ids)));
}

export async function clearCart(): Promise<Outcome> {
  return act(() => handeln.clearCart());
}

// --- Vorschläge und Ideen ----------------------------------------------------

export async function acceptSuggestion(key: string, time: string): Promise<Outcome> {
  return act(() => handeln.accept(str(key), str(time)));
}

export async function declineSuggestion(key: string): Promise<Outcome> {
  return act(() => handeln.decline(str(key)));
}

export async function acceptIdea(id: number): Promise<Outcome> {
  return act(() => handeln.acceptIdea(Number(id)));
}

export async function declineIdea(id: number): Promise<Outcome> {
  return act(() => handeln.declineIdea(Number(id)));
}

export async function freshIdeas(): Promise<Outcome> {
  return act(async () => {
    if (!hasClaude()) return { ok: false, error: "Der Schlüssel für Claude fehlt noch." };
    try {
      const count = await findIdeas(await loadToday());
      if (count === null) return { ok: false, error: "Für heute reicht es mit Ideen. Morgen habe ich neue." };
      return { ok: true, text: count === 0 ? "Gerade fällt mir nichts Gutes ein" : "Da sind neue Ideen" };
    } catch (error) {
      console.error("ideen:", (error as Error).message);
      return { ok: false, error: describeError(error) };
    }
  });
}

// --- Gespräch ----------------------------------------------------------------

export async function clearChat(): Promise<Outcome> {
  return act(() => {
    aufgaben.clearChat();
    return { ok: true, text: "Gespräch geleert" };
  });
}

/** Nimmt zurück, was Damon in einer Antwort getan hat. */
export async function takeBackReceipt(messageId: number, index: number): Promise<Outcome> {
  return act(() => {
    const undo = aufgaben.takeReceipt(Number(messageId), Number(index))?.undo;
    return undo ? handeln.takeBack(undo) : { ok: false, error: "Das ist schon zurückgenommen." };
  });
}

// --- Einstellungen -----------------------------------------------------------

export async function setFrequency(value: string): Promise<Outcome> {
  return act(() => {
    aufgaben.saveSetting("vorschlaege", parseFrequency(value));
    return { ok: true, text: "Gespeichert" };
  });
}

export async function setSwitch(name: "karte" | "ideen" | "essen", on: boolean): Promise<Outcome> {
  return act(() => {
    if (name === "karte") switchCard(on === true);
    if (name === "ideen") switchIdeas(on === true);
    if (name === "essen") switchMealHint(on === true);
    return { ok: true, text: "Gespeichert" };
  });
}

/** Lieblingsrubriken und Verein für die Zeitung. Was nicht passt, lässt `parseChoice` weg. */
export async function choosePaper(choice: unknown): Promise<Outcome> {
  return act(() => {
    savePaperChoice(choice);
    return { ok: true, text: "Gespeichert" };
  });
}

export async function revokeAccess(clientId: string): Promise<Outcome> {
  return act(() => {
    revokeClient(str(clientId));
    return { ok: true, text: "Zugang entzogen" };
  });
}

// --- Push --------------------------------------------------------------------

export async function subscribe(subscription: Subscription): Promise<boolean> {
  await requireLogin();
  const { endpoint, keys } = subscription ?? {};
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) return false;
  if (typeof keys?.p256dh !== "string" || typeof keys.auth !== "string") return false;
  saveSubscription({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
  // Das neue Gerät soll die Heute-Karte gleich bekommen, nicht erst bei der nächsten Änderung.
  aufgaben.saveSetting("karte-stand", "");
  return true;
}

export async function unsubscribe(endpoint: string): Promise<void> {
  await requireLogin();
  removeSubscription(str(endpoint));
}

export async function testPush(): Promise<number> {
  await requireLogin();
  return sendPush({ title: "Damon ist da", text: "So melde ich mich, wenn etwas ansteht.", url: "/", tag: "probe" });
}
