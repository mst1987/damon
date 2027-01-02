import "server-only";

import { ideaById, settleIdea } from "@/lib/alltag";
import type { ArticleInput } from "@/lib/artikel";
import * as aufgaben from "@/lib/aufgaben";
import type { Area } from "@/lib/bereich";
import type { RoutineInput, TaskInput } from "@/lib/eingabe";
import { rememberBought, takeBackMeal } from "@/lib/essen-handeln";
import * as haushalt from "@/lib/haushalt";
import { loadToday } from "@/lib/heute";
import { takeBackHobby } from "@/lib/hobby";
import type { PlanItem } from "@/lib/plan";
import { changeMail } from "@/lib/post-ablage";
import { recallReply, takeBackMail } from "@/lib/post-handeln";
import { dismissals } from "@/lib/vorschlag";
import { addDays, enumerate, isTime, nowLocal, postponeTime, relativeDay } from "@/lib/zeit";
import type { Receipt, Undo } from "@/lib/zurueck";

/**
 * Alles, was Damon tun kann – einmal, für die Knöpfe der App, die Knöpfe an
 * einem Hinweis, das Gespräch und die Claude-App. Jeder Schritt sagt in einem
 * Satz, was geschehen ist, und wie er sich zurücknehmen lässt. Die Anmeldung
 * prüft der Aufrufer.
 */

export type Outcome = ({ ok: true } & Receipt) | { ok: false; error: string };

const done = (text: string, undo?: Undo): Outcome => ({ ok: true, text, ...(undo && { undo }) });
const failed = (error: string): Outcome => ({ ok: false, error });
const REFUSED = "Der Haushaltshilfer hat das nicht angenommen.";
const GONE = "Das steht nicht mehr im Plan.";

const quote = (title: string) => `„${title}“`;

/** Die Aufgabe, wie sie gerade ist – aus Damons Datenbank oder frisch aus dem Haushalt. */
async function find(source: string, id: string): Promise<PlanItem | null> {
  if (source !== "haushalt") return aufgaben.taskById(id);
  const { shared, done: finished } = await loadToday();
  return [...shared, ...finished].find((item) => item.source === "haushalt" && item.id === id) ?? null;
}

const before = ({ id, title, day, time }: PlanItem): Undo => ({ was: "aufgabe", id, title, day, time });

// --- Aufgaben ----------------------------------------------------------------

/** `area` nur, wenn klar ist, wozu es gehört. Sonst wird vermutet (`bereich.ts`). */
export function create(input: TaskInput & { area?: Area }): Outcome {
  const id = aufgaben.createTask(input);
  const { day: today } = nowLocal();
  const when = input.day ? `${relativeDay(input.day, today)}${input.time ? ` um ${input.time}` : ""}: ` : "";
  return done(`${when}${input.title}`, { was: "aufgabe-weg", id });
}

export async function complete(source: string, id: string): Promise<Outcome> {
  const item = await find(source, id);
  if (!item) return failed(GONE);
  if (source === "haushalt") {
    if (!(await haushalt.completeHouseholdTask(id))) return failed(`${REFUSED} Bitte dort abhaken.`);
    return done(`${quote(item.title)} geschafft`, { was: "haushalt-offen", id });
  }
  aufgaben.completeTask(id, nowLocal().day);
  return done(`${quote(item.title)} geschafft`, before(item));
}

export async function reopen(source: string, id: string): Promise<Outcome> {
  if (source === "haushalt") {
    return (await haushalt.reopenHouseholdTask(id)) ? done("Wieder offen") : failed(REFUSED);
  }
  aufgaben.reopenTask(id, nowLocal().day);
  return done("Wieder offen");
}

/** Gibt einer Aufgabe heute eine Uhrzeit. Im Haushaltshilfer ändert sich dadurch nichts. */
export async function schedule(source: string, id: string, time: string): Promise<Outcome> {
  const item = await find(source, id);
  if (!item || !isTime(time)) return failed(GONE);
  const now = nowLocal();
  if (source === "haushalt") {
    const mark = aufgaben.householdMarks(now.day).get(id);
    aufgaben.scheduleHousehold(id, now.day, time);
    return done(`${quote(item.title)} heute um ${time}`, { was: "haushalt-zeit", id, time: mark?.time ?? null });
  }
  aufgaben.scheduleTask(id, now, time);
  return done(`${quote(item.title)} heute um ${time}`, before(item));
}

export async function later(source: string, id: string, minutes = 15): Promise<Outcome> {
  const item = await find(source, id);
  if (!item) return failed(GONE);
  const now = nowLocal();
  // Die alte Uhrzeit zählt nur, wenn sie heute gilt.
  return schedule(source, id, postponeTime(item.day === now.day ? item.time : null, now.time, minutes));
}

/** Auf einen anderen Tag. Haushalt und Routinen kennen dafür eigene Regeln. */
export async function move(source: string, id: string, day: string): Promise<Outcome> {
  const item = await find(source, id);
  if (!item) return failed(GONE);
  const { day: today } = nowLocal();
  const text = `${quote(item.title)} auf ${day === addDays(today, 1) ? "morgen" : relativeDay(day, today)}`;
  if (source === "haushalt") {
    if (day !== addDays(today, 1)) return failed("Haushaltsaufgaben lassen sich hier nur auf morgen legen.");
    const shifted = await haushalt.shiftHouseholdTask(id, "morgen");
    if (!shifted) return failed(REFUSED);
    return done(text, shifted.before ? { was: "haushalt-termin", id, due: shifted.before } : undefined);
  }
  if (item.routine) return failed("Eine Routine hat an jedem Tag ihren eigenen Eintrag. Lass sie heute aus.");
  aufgaben.moveTask(id, day);
  return done(text, before(item));
}

/** Weg damit: Eigenes wird gestrichen, Routinen und Haushalt setzen nur dieses Mal aus. */
export async function skip(source: string, id: string): Promise<Outcome> {
  const item = await find(source, id);
  if (!item) return failed(GONE);
  if (source === "haushalt") {
    const skipped = await haushalt.shiftHouseholdTask(id, "auslassen");
    if (!skipped) return failed(REFUSED);
    return done(
      `${quote(item.title)} ${item.routine ? "diesmal ausgelassen" : "gestrichen"}`,
      skipped.before ? { was: "haushalt-termin", id, due: skipped.before } : undefined
    );
  }
  aufgaben.dropTask(id);
  return done(`${quote(item.title)} ${item.routine ? "heute ausgelassen" : "gestrichen"}`, before(item));
}

export function edit(id: string, input: TaskInput): Outcome {
  const item = aufgaben.taskById(id);
  if (!item) return failed(GONE);
  aufgaben.updateTask(id, input);
  return done(`${quote(input.title)} geändert`, before(item));
}

const BELONGS: Record<Area, string> = { work: "zur Arbeit", home: "nach Hause", hobby: "zu den Hobbys" };
/** Wozu etwas gehört. Bei einer Routine gilt es für alle ihre Tage. */
export function belong(source: string, id: string, area: Area): Outcome {
  if (source === "haushalt") return failed("Was aus dem Haushalt kommt, gehört immer nach Hause.");
  const routineId = source === "routine" ? id : aufgaben.routineOf(id);
  const item = routineId === null ? aufgaben.taskById(id) : aufgaben.listRoutines().find((routine) => routine.id === routineId);
  if (!item) return failed(GONE);
  const of = routineId === null ? "task" : "routine";
  aufgaben.setArea(of, item.id, area);
  return done(`${quote(item.title)} gehört jetzt ${BELONGS[area]}`, { was: "bereich", of, id: item.id, area: item.area ?? null });
}

/** Feierabend: Bis morgen ist Ruhe. Oder doch noch einmal auf. */
export function closeDay(closed: boolean): Outcome {
  aufgaben.setClosed(nowLocal().day, closed);
  return done(closed ? "Schönen Feierabend" : "Weiter geht’s");
}

// --- Routinen ----------------------------------------------------------------

export function startRoutine(input: RoutineInput & { area?: Area }): Outcome {
  const id = aufgaben.createRoutine(input, nowLocal().day);
  return done(`Neue Routine: ${input.title}`, { was: "routine", id, active: false });
}

export function endRoutine(id: string): Outcome {
  const routine = aufgaben.listRoutines().find((entry) => entry.id === id);
  if (!routine) return failed("Diese Routine gibt es nicht mehr.");
  aufgaben.endRoutine(id);
  return done(`Routine ${quote(routine.title)} beendet`, { was: "routine", id, active: true });
}

// --- Einkauf -----------------------------------------------------------------

async function articles() {
  const household = await haushalt.loadHousehold();
  return household.status === "da" ? household.data : null;
}

const labelled = ({ name, amount }: { name: string; amount: string | null }) => (amount ? `${amount} ${name}` : name);

export async function addArticles(input: readonly ArticleInput[]): Promise<Outcome> {
  if (input.length === 0) return failed("Bitte einen Artikel nennen.");
  const answer = await haushalt.addArticles(input);
  if (!answer) return failed(REFUSED);
  if (answer.added.length === 0) {
    return done(`${enumerate(answer.already)} ${answer.already.length === 1 ? "steht" : "stehen"} schon drauf`);
  }
  const added = input.filter(({ name }) => answer.added.includes(name));
  return done(`${enumerate((added.length > 0 ? added : input).map(labelled))} auf der Liste`, {
    was: "artikel-weg",
    names: answer.added,
  });
}

export async function moveArticles(ids: readonly string[], cart: boolean): Promise<Outcome> {
  const data = await articles();
  const chosen = [...(data?.shopping ?? []), ...(data?.cart ?? [])].filter(({ id }) => id !== null && ids.includes(id));
  if (chosen.length === 0) return failed("Das steht nicht mehr auf der Liste.");
  for (const { id } of chosen) if (!(await haushalt.putInCart(id!, cart))) return failed(REFUSED);
  return done(`${enumerate(chosen.map(({ name }) => name))} ${cart ? "im Wagen" : "zurück auf der Liste"}`, {
    was: "wagen",
    ids: chosen.map(({ id }) => id!),
    cart: !cart,
  });
}

export async function removeArticles(ids: readonly string[]): Promise<Outcome> {
  const data = await articles();
  const inCart = new Set(data?.cart.map(({ id }) => id));
  const chosen = [...(data?.shopping ?? []), ...(data?.cart ?? [])].filter(({ id }) => id !== null && ids.includes(id));
  if (chosen.length === 0) return failed("Das steht nicht mehr auf der Liste.");
  for (const { id } of chosen) if (!(await haushalt.removeArticle(id!))) return failed(REFUSED);
  return done(`${enumerate(chosen.map(({ name }) => name))} entfernt`, {
    was: "artikel",
    items: chosen.map(({ name, amount }) => ({ name, amount })),
    cart: chosen.every(({ id }) => inCart.has(id)),
  });
}

/** Nach dem Einkauf: Was im Wagen liegt, ist gekauft. */
export async function clearCart(): Promise<Outcome> {
  const cart = (await articles())?.cart ?? [];
  if (cart.length === 0) return failed("Im Wagen liegt nichts.");
  if (!(await haushalt.clearCart())) return failed(REFUSED);
  rememberBought(cart.map(({ name }) => name));
  return done(cart.length === 1 ? `${cart[0].name} eingekauft` : `${cart.length} Dinge eingekauft`, {
    was: "artikel",
    items: cart.map(({ name, amount }) => ({ name, amount })),
    cart: true,
  });
}

// --- Essen -------------------------------------------------------------------

/** Was mit dem Essensplan geschieht, steht in `essen-handeln.ts`. */
export { allowFood, avoidFood, changeIngredient, clearDay, declineMeals, markStock, planLeftover, planMeal, planWeek, restMeals, swapDays } from "@/lib/essen-handeln";

// --- Hobbys ------------------------------------------------------------------

/** Was mit den Hobbys geschieht, steht in `hobby.ts`. */
export { declineSport, didHobby, dropHobby, judgeIdea, passIdea, startSport, tryIdea, undoHobby } from "@/lib/hobby";

// --- Post --------------------------------------------------------------------

/** Was mit Mails geschieht, steht in `post-handeln.ts`. */
export { always, answerFamily, answerQuestion, bringBack, forgetRule, later as laterMail, never, protect, protectSender, putIn, queueReply, saveDraft, setFamilyNames, settle, trash } from "@/lib/post-handeln";

/** Aus einer Mail wird eine Aufgabe. Den Titel hat der Nutzer bestätigt; erst als Aufgabe ist er auch für Claude sichtbar. */
export function taskFromMail(mailId: string, input: TaskInput): Outcome {
  const outcome = create(input);
  if (outcome.ok && outcome.undo?.was === "aufgabe-weg") changeMail(mailId, { taskId: outcome.undo.id });
  return outcome;
}

// --- Zurücknehmen ------------------------------------------------------------

export async function takeBack(undo: Undo): Promise<Outcome> {
  const { day } = nowLocal();
  let ok = true;
  switch (undo.was) {
    case "aufgabe":
      aufgaben.restoreTask(undo.id, undo);
      break;
    case "aufgabe-weg":
      aufgaben.dropTask(undo.id);
      break;
    case "haushalt-offen":
      ok = await haushalt.reopenHouseholdTask(undo.id);
      break;
    case "haushalt-termin":
      ok = await haushalt.restoreHouseholdTask(undo.id, undo.due);
      break;
    case "haushalt-zeit":
      aufgaben.scheduleHousehold(undo.id, day, undo.time);
      break;
    case "wagen":
      for (const id of undo.ids) ok = (await haushalt.putInCart(id, undo.cart)) && ok;
      break;
    case "artikel": {
      ok = (await haushalt.addArticles(undo.items)) !== null;
      if (!ok || !undo.cart) break;
      // Beim Zurücklegen entstehen neue Kennungen, deshalb über den Namen.
      const names = undo.items.map(({ name }) => name.toLowerCase());
      for (const { id, name } of (await articles())?.shopping ?? []) {
        if (id && names.includes(name.toLowerCase())) ok = (await haushalt.putInCart(id, true)) && ok;
      }
      break;
    }
    case "artikel-weg": {
      const names = undo.names.map((name) => name.toLowerCase());
      for (const { id, name } of (await articles())?.shopping ?? []) {
        if (id && names.includes(name.toLowerCase())) ok = (await haushalt.removeArticle(id)) && ok;
      }
      break;
    }
    case "routine":
      if (undo.active) aufgaben.resumeRoutine(undo.id, day);
      else aufgaben.endRoutine(undo.id);
      break;
    case "bereich":
      aufgaben.setArea(undo.of, undo.id, undo.area);
      break;
    case "post":
      return takeBackMail(undo);
    case "post-versand":
      return recallReply(undo.id);
    case "essen":
      return takeBackMeal(undo);
    case "hobby":
      return takeBackHobby(undo);
  }
  return ok ? done("Zurückgenommen") : failed(REFUSED);
}

// --- Vorschläge und Ideen ----------------------------------------------------

/**
 * Nimmt einen Vorschlag an. Er wird neu berechnet statt dem Absender geglaubt;
 * nur die gezeigte Uhrzeit kommt mit, sonst rutschte sie beim Zögern weiter.
 */
export async function accept(key: string, shownTime: string): Promise<Outcome> {
  const { now, suggestions } = await loadToday();
  const action = suggestions.find((entry) => entry.key === key)?.action;
  if (!action) return failed("Der Vorschlag passt nicht mehr.");

  if (action.kind === "routine") return startRoutine({ title: action.title, days: action.days, time: null });
  if (action.kind === "artikel") return addArticles(action.names.map((name) => ({ name, amount: null })));
  const time = isTime(shownTime) && shownTime > now.time ? shownTime : action.time;
  if (action.kind === "einkaufen") return create({ title: "Einkaufen", day: now.day, time });
  return schedule(action.source, action.id, time);
}

export function decline(key: string): Outcome {
  if (!key || key.length > 400) return failed("Der Vorschlag passt nicht mehr.");
  for (const entry of dismissals(key, nowLocal().day)) aufgaben.dismiss(entry.key, entry.until);
  return done("Gut, dann nicht");
}

export async function acceptIdea(id: number): Promise<Outcome> {
  const idea = ideaById(id);
  if (!idea) return failed("Die Idee ist nicht mehr da.");
  const { action } = idea;
  const { day } = nowLocal();
  let outcome: Outcome = done("Gemerkt");
  if (action.kind === "aufgabe") outcome = create({ title: action.title, day: action.day ?? day, time: action.time });
  if (action.kind === "routine") outcome = startRoutine({ title: action.title, days: action.days, time: action.time });
  if (action.kind === "einkauf") outcome = await addArticles(action.names.map((name) => ({ name, amount: null })));
  if (outcome.ok) settleIdea(id, "ja");
  return outcome;
}

export function declineIdea(id: number): Outcome {
  settleIdea(id, "nein");
  return done("Merke ich mir");
}
