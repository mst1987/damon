import { isArea, type Area } from "@/lib/bereich";
import { parseMealUndo, type MealUndo } from "@/lib/essen-daten";
import { parseHobbyUndo, type HobbyUndo } from "@/lib/hobby-regeln";
import { isFolder, type Folder } from "@/lib/post-regeln";
import { isDay, isTime } from "@/lib/zeit";

/**
 * Wie sich ein Schritt zurücknehmen lässt. Jede Änderung in `handeln.ts` gibt
 * so eine Beschreibung mit; Kurzmeldung und Gespräch reichen sie unverändert
 * zurück. Sie kommt damit aus dem Browser und wird hier geprüft.
 */

export type Undo =
  /** Eigene Aufgabe wieder so, wie sie war. */
  | { was: "aufgabe"; id: string; title: string; day: string | null; time: string | null }
  | { was: "aufgabe-weg"; id: string }
  | { was: "haushalt-offen"; id: string }
  | { was: "haushalt-termin"; id: string; due: string }
  | { was: "haushalt-zeit"; id: string; time: string | null }
  | { was: "artikel"; items: { name: string; amount: string | null }[]; cart: boolean }
  | { was: "artikel-weg"; names: string[] }
  | { was: "wagen"; ids: string[]; cart: boolean }
  | { was: "routine"; id: string; active: boolean }
  /** Wozu etwas vorher gehörte. `null`: Damon hat es vermutet. */
  | { was: "bereich"; of: "task" | "routine"; id: string; area: Area | null }
  /** Eine Mail wieder in den Eingang und in ihr Fach (`null`: Damon sortiert), dazu Gelerntes ab- und angeschaltet. */
  | { was: "post"; id: string | null; folder: Folder | null; until: string | null; off: number[]; on: number[] }
  /** Eine Antwort, die noch wartet. */
  | { was: "post-versand"; id: string }
  /** Essensplan, „essen wir nicht“, Schrank und Rezept (`essen-daten.ts`). */
  | MealUndo
  /** Was Damon über die Hobbys weiss (`hobby-regeln.ts`). */
  | HobbyUndo;

/** Was Damon getan hat, als eine Zeile zum Nachlesen und Zurücknehmen. */
export type Receipt = { text: string; undo?: Undo; undone?: boolean };

const isId = (value: unknown): value is string => typeof value === "string" && value !== "" && value.length <= 100;
const isName = (value: unknown): value is string => typeof value === "string" && value !== "" && value.length <= 120;
const orNull = (check: (value: string) => boolean) => (value: unknown): value is string | null =>
  value === null || (typeof value === "string" && check(value));
const dayOrNull = orNull(isDay);
const timeOrNull = orNull(isTime);
const amountOrNull = orNull((value) => value.length <= 40);
const momentOrNull = orNull((value) => value.length === 16 && value[10] === " " && isDay(value.slice(0, 10)) && isTime(value.slice(11)));
const areNumbers = (value: unknown): value is number[] => Array.isArray(value) && value.length <= 20 && value.every((entry) => Number.isSafeInteger(entry) && entry > 0);
const few = (value: unknown): value is unknown[] => Array.isArray(value) && value.length > 0 && value.length <= 100;

export function parseUndo(value: unknown): Undo | null {
  if (typeof value !== "object" || value === null) return null;
  const { was, id, title, day, time, due, items, cart, names, ids, active, folder, until, off, on, of, area } = value as Record<string, unknown>;
  switch (was) {
    case "aufgabe":
      return isId(id) && isName(title) && dayOrNull(day) && timeOrNull(time) ? { was, id, title, day, time } : null;
    case "aufgabe-weg":
    case "haushalt-offen":
      return isId(id) ? { was, id } : null;
    case "haushalt-termin":
      return isId(id) && typeof due === "string" && !Number.isNaN(Date.parse(due)) ? { was, id, due } : null;
    case "haushalt-zeit":
      return isId(id) && timeOrNull(time) ? { was, id, time } : null;
    case "artikel": {
      if (!few(items) || typeof cart !== "boolean") return null;
      const checked = items.flatMap((item) => {
        const { name, amount } = (item ?? {}) as Record<string, unknown>;
        return isName(name) && amountOrNull(amount) ? [{ name, amount }] : [];
      });
      return checked.length === items.length ? { was, items: checked, cart } : null;
    }
    case "artikel-weg":
      return few(names) && names.every(isName) ? { was, names } : null;
    case "wagen":
      return few(ids) && ids.every(isId) && typeof cart === "boolean" ? { was, ids, cart } : null;
    case "routine":
      return isId(id) && typeof active === "boolean" ? { was, id, active } : null;
    case "bereich":
      return isId(id) && (of === "task" || of === "routine") && (area === null || isArea(area)) ? { was, of, id, area } : null;
    case "post":
      return (id === null || isId(id)) && (folder === null || isFolder(folder)) && momentOrNull(until) && areNumbers(off) && areNumbers(on) ? { was, id, folder, until, off, on } : null;
    case "post-versand":
      return isId(id) ? { was, id } : null;
    case "essen":
      return parseMealUndo(value);
    case "hobby":
      return parseHobbyUndo(value);
    default:
      return null;
  }
}

/** Quittungen aus der Datenbank. Unlesbares fällt weg, statt das Gespräch zu verhindern. */
export function parseReceipts(json: string | null): Receipt[] {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry): Receipt[] => {
      const { text, undo, undone } = (entry ?? {}) as Record<string, unknown>;
      if (typeof text !== "string") return [];
      const checked = parseUndo(undo);
      return [{ text, ...(checked && { undo: checked }), ...(undone === true && { undone }) }];
    });
  } catch {
    return [];
  }
}
