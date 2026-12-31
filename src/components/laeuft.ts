"use client";

import { useSyncExternalStore } from "react";

/** Wie viele Aktionen gerade laufen – solange eine läuft, tippt Damon. */
let running = 0;
const listeners = new Set<() => void>();

export function changeRunning(by: 1 | -1) {
  running += by;
  listeners.forEach((listener) => listener());
}

export function useRunning(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => running > 0,
    () => false
  );
}
