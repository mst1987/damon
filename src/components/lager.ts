"use client";

import { useSyncExternalStore } from "react";

/** Ein kleiner gemeinsamer Zustand für Bausteine, die weit auseinander sitzen. */
export function createStore<T extends object>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    get: () => value,
    set(change: Partial<T>) {
      value = { ...value, ...change };
      listeners.forEach((listener) => listener());
    },
    /** `pick` muss für denselben Stand dasselbe liefern, also nichts neu bauen. */
    use: <U,>(pick: (value: T) => U): U => useSyncExternalStore(subscribe, () => pick(value), () => pick(initial)),
  };
}
