"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import * as aufgaben from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { parseRoutine, parseTask } from "@/lib/eingabe";
import { converse, describeError, hasClaude, MAX_MESSAGE, MESSAGES_PER_DAY } from "@/lib/gespraech";
import * as handeln from "@/lib/handeln";
import { addShoppingItem } from "@/lib/haushalt";
import { loadToday } from "@/lib/heute";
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
import { addDays, nextMonday, nowLocal } from "@/lib/zeit";

/** Jede Action ausser der Anmeldung beginnt mit `requireLogin`. */

export type FormState = { error?: string; ok?: number };

const throttle = createThrottle();
const id = (form: FormData) => String(form.get("id") ?? "");
const refresh = () => revalidatePath("/", "layout");

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const env = sessionEnv();
  if (!env) return { error: "Damon ist noch nicht eingerichtet: DAMON_PASSWORT oder AUTH_SECRET fehlt." };
  if (throttle.blocked()) return { error: "Zu viele Versuche. Bitte in fünf Minuten noch einmal." };
  if (!(await passwordMatches(String(form.get("passwort") ?? ""), env))) {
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
  redirect("/");
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// --- Aufgaben ----------------------------------------------------------------

export async function addTask(prev: FormState, form: FormData): Promise<FormState> {
  await requireLogin();
  const parsed = parseTask(form);
  if (!parsed.ok) return { error: parsed.error };
  aufgaben.createTask(parsed.value);
  refresh();
  return { ok: (prev.ok ?? 0) + 1 };
}

export async function editTask(prev: FormState, form: FormData): Promise<FormState> {
  await requireLogin();
  const parsed = parseTask(form);
  if (!parsed.ok) return { error: parsed.error };
  aufgaben.updateTask(id(form), parsed.value);
  refresh();
  return { ok: (prev.ok ?? 0) + 1 };
}

export async function complete(prev: FormState, form: FormData): Promise<FormState> {
  await requireLogin();
  if (!(await handeln.complete(String(form.get("quelle")), id(form)))) {
    return { error: "Das hat der Haushaltshilfer nicht angenommen. Bitte dort abhaken." };
  }
  refresh();
  return { ok: (prev.ok ?? 0) + 1 };
}

export async function reopen(form: FormData): Promise<void> {
  await requireLogin();
  aufgaben.reopenTask(id(form), nowLocal().day);
  refresh();
}

export async function postpone(form: FormData): Promise<void> {
  await requireLogin();
  await handeln.later(String(form.get("quelle")), id(form));
  refresh();
}

export async function move(form: FormData): Promise<void> {
  await requireLogin();
  const today = nowLocal().day;
  aufgaben.moveTask(id(form), form.get("ziel") === "woche" ? nextMonday(today) : addDays(today, 1));
  refresh();
}

export async function drop(form: FormData): Promise<void> {
  await requireLogin();
  aufgaben.dropTask(id(form));
  refresh();
}

export async function closeDay(form: FormData): Promise<void> {
  await requireLogin();
  aufgaben.setClosed(nowLocal().day, form.get("zu") === "1");
  refresh();
}

export async function addToShopping(prev: FormState, form: FormData): Promise<FormState> {
  await requireLogin();
  const name = String(form.get("artikel") ?? "").trim();
  if (!name || name.length > 100) return { error: "Bitte einen Artikel nennen." };
  if (!(await addShoppingItem(name))) return { error: "Der Haushaltshilfer hat das nicht angenommen." };
  refresh();
  return { ok: (prev.ok ?? 0) + 1 };
}

// --- Gespräch ----------------------------------------------------------------

export async function sendMessage(prev: FormState, form: FormData): Promise<FormState> {
  await requireLogin();
  const text = String(form.get("text") ?? "").trim();
  if (!text || text.length > MAX_MESSAGE) return { error: "Bitte schreib mir etwas, höchstens 4000 Zeichen." };
  if (!hasClaude()) return { error: "Der Schlüssel für Claude fehlt noch." };
  const today = await loadToday();
  if (!aufgaben.takeChatTurn(today.now.day, MESSAGES_PER_DAY)) {
    return { error: "Für heute ist die Grenze erreicht. Morgen geht es weiter." };
  }

  // Zuerst speichern: Fällt Claude aus, ist die Nachricht nicht verloren.
  aufgaben.addChatMessage("user", text, today.now.day);
  try {
    const reply = await converse(aufgaben.chatMessages(40), today);
    aufgaben.addChatMessage("assistant", reply, today.now.day);
  } catch (error) {
    console.error("gespräch:", (error as { status?: number }).status ?? "", (error as Error).message);
    refresh();
    return { error: describeError(error) };
  }
  refresh();
  return { ok: (prev.ok ?? 0) + 1 };
}

export async function clearChat(): Promise<void> {
  await requireLogin();
  aufgaben.clearChat();
  refresh();
}

// --- Vorschläge --------------------------------------------------------------

export async function acceptSuggestion(prev: FormState, form: FormData): Promise<FormState> {
  await requireLogin();
  const ok = await handeln.accept(String(form.get("key")), String(form.get("zeit")));
  refresh();
  return ok ? { ok: (prev.ok ?? 0) + 1 } : { error: "Der Vorschlag passt nicht mehr." };
}

export async function declineSuggestion(form: FormData): Promise<void> {
  await requireLogin();
  handeln.decline(String(form.get("key") ?? ""));
  refresh();
}

export async function setFrequency(form: FormData): Promise<void> {
  await requireLogin();
  aufgaben.saveSetting("vorschlaege", parseFrequency(form.get("haeufigkeit")));
  refresh();
}

// --- Routinen ----------------------------------------------------------------

export async function addRoutine(prev: FormState, form: FormData): Promise<FormState> {
  await requireLogin();
  const parsed = parseRoutine(form);
  if (!parsed.ok) return { error: parsed.error };
  aufgaben.createRoutine(parsed.value, nowLocal().day);
  refresh();
  return { ok: (prev.ok ?? 0) + 1 };
}

export async function stopRoutine(form: FormData): Promise<void> {
  await requireLogin();
  aufgaben.endRoutine(id(form));
  refresh();
}

// --- Push --------------------------------------------------------------------

export async function subscribe(subscription: Subscription): Promise<boolean> {
  await requireLogin();
  const { endpoint, keys } = subscription ?? {};
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) return false;
  if (typeof keys?.p256dh !== "string" || typeof keys.auth !== "string") return false;
  saveSubscription({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
  return true;
}

export async function unsubscribe(endpoint: string): Promise<void> {
  await requireLogin();
  removeSubscription(String(endpoint));
}

export async function testPush(): Promise<number> {
  await requireLogin();
  return sendPush({ title: "Damon ist da", text: "So melde ich mich, wenn etwas ansteht.", url: "/", tag: "probe" });
}
