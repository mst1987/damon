"use client";

import { useSyncExternalStore } from "react";

/**
 * Was gerade passiert, damit Damon mitmacht: Solange eine Aktion läuft, tippt
 * er; ist etwas abgehakt, macht er einen Luftsprung.
 */
let running = 0;
let cheering = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function changeRunning(by: 1 | -1) {
  running += by;
  notify();
}

export function cheer() {
  cheering = true;
  clearTimeout(timer);
  timer = setTimeout(() => {
    cheering = false;
    notify();
  }, 1800);
  notify();
}

export function useActivity(): "arbeitet" | "fertig" | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (cheering ? "fertig" : running > 0 ? "arbeitet" : null),
    () => null
  );
}
