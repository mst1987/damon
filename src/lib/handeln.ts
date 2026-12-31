import "server-only";

import * as aufgaben from "@/lib/aufgaben";
import { completeHouseholdTask } from "@/lib/haushalt";
import { loadToday } from "@/lib/heute";
import { dismissedUntil } from "@/lib/vorschlag";
import { isTime, nowLocal, postponeTime } from "@/lib/zeit";

/**
 * Was sich aus der App **und** direkt aus einem Hinweis heraus tun lässt. Beide
 * Wege gehen hier durch; die Anmeldung prüft der Aufrufer.
 */

export async function complete(source: string, id: string): Promise<boolean> {
  if (source === "haushalt") return completeHouseholdTask(id);
  aufgaben.completeTask(id, nowLocal().day);
  return true;
}

export async function later(source: string, id: string, minutes = 15): Promise<boolean> {
  const now = nowLocal();
  if (source !== "haushalt") {
    aufgaben.postponeTask(id, now, minutes);
    return true;
  }
  const item = (await loadToday(now)).shared.find((entry) => entry.id === id);
  if (!item) return false;
  const from = item.day === now.day ? item.time : null;
  aufgaben.scheduleHousehold(id, now.day, postponeTime(from, now.time, minutes));
  return true;
}

/**
 * Nimmt einen Vorschlag an. Er wird neu berechnet statt dem Absender geglaubt;
 * nur die gezeigte Uhrzeit kommt mit, sonst rutschte sie beim Zögern weiter.
 */
export async function accept(key: string, shownTime: string): Promise<boolean> {
  const { now, suggestions } = await loadToday();
  const action = suggestions.find((entry) => entry.key === key)?.action;
  if (!action) return false;

  if (action.kind === "routine") {
    aufgaben.createRoutine({ title: action.title, days: action.days, time: null }, now.day);
    return true;
  }
  const time = isTime(shownTime) && shownTime > now.time ? shownTime : action.time;
  if (action.kind === "einkaufen") {
    aufgaben.createTask({ title: "Einkaufen", day: now.day, time });
  } else if (action.source === "haushalt") {
    aufgaben.scheduleHousehold(action.id, now.day, time);
  } else {
    aufgaben.scheduleTask(action.id, now, time);
  }
  return true;
}

export function decline(key: string): void {
  if (!key || key.length > 200) return;
  aufgaben.dismiss(key, dismissedUntil(key, nowLocal().day));
}
