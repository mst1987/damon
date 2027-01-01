"use client";

import { createStore } from "@/components/lager";
import type { Outcome } from "@/lib/handeln";
import type { Undo } from "@/lib/zurueck";

/**
 * Was gerade passiert, ausserhalb der Bausteine: Wer abhakt, dessen Zeile
 * verschwindet mit der Antwort – Meldung, Rückgängig und Damons Luftsprung
 * müssen das überleben.
 */

export type Notice = { id: number; text: string; undo?: Undo; error?: boolean };

const store = createStore({ running: 0, cheering: false, notices: [] as readonly Notice[] });

export const useNotices = () => store.use(({ notices }) => notices);

/** Solange etwas läuft, tippt Damon; ist etwas geschafft, macht er einen Luftsprung. */
export const useActivity = () =>
  store.use(({ cheering, running }) => (cheering ? "fertig" : running > 0 ? "arbeitet" : null));

export const changeRunning = (by: 1 | -1) => store.set({ running: store.get().running + by });

let cheerTimer: ReturnType<typeof setTimeout> | undefined;
export function cheer() {
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => store.set({ cheering: false }), 2000);
  store.set({ cheering: true });
}

let lastId = 0;
/** Es steht immer nur die letzte Meldung da; ein Stapel verdeckte nur die Knöpfe darunter. */
export function notify(notice: Omit<Notice, "id">) {
  lastId += 1;
  const id = lastId;
  store.set({ notices: [{ ...notice, id }] });
  setTimeout(() => dismiss(id), notice.undo || notice.error ? 6000 : 3000);
}
export const dismiss = (id: number) => store.set({ notices: store.get().notices.filter((notice) => notice.id !== id) });

/** So lange dauert der Abgang einer Zeile oder Ware. */
export const LEAVE_MS = 810;
export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const OFFLINE = "Das hat nicht geklappt. Bist du online?";

/**
 * Führt eine Aktion aus und meldet das Ergebnis. Rückgabe: Hat es geklappt?
 * `silent` meldet auch Fehler nicht: In der Wohnung sagt Damon selbst, was war.
 */
export async function perform(
  run: () => Promise<Outcome>,
  { celebrate = false, quiet = false, silent = false }: { celebrate?: boolean; quiet?: boolean; silent?: boolean } = {}
): Promise<boolean> {
  changeRunning(1);
  try {
    const outcome = await run();
    if (!outcome.ok) {
      if (!silent) notify({ text: outcome.error, error: true });
    } else {
      if (celebrate) cheer();
      if (!quiet && !silent) notify({ text: outcome.text, undo: outcome.undo });
    }
    return outcome.ok;
  } catch (error) {
    // Die Sitzung ist abgelaufen, Next wechselt gerade zur Anmeldung.
    if (String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) return false;
    if (!silent) notify({ text: OFFLINE, error: true });
    return false;
  } finally {
    changeRunning(-1);
  }
}
