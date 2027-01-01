"use client";

import { createStore } from "@/components/lager";

/**
 * Wo Damon beim Reden gerade ist. Die Sprechblase zeigt es, die Figur bewegt
 * dazu den Mund, und wer Damon antippt, blättert weiter.
 */
const store = createStore({ keys: [] as readonly string[], key: null as string | null, index: 0, round: 0 });

const placeOf = (keys: readonly string[], key: string | null, index: number) => {
  const at = key === null ? index : keys.indexOf(key);
  // Ist der Satz weg, etwa weil er angenommen wurde, rückt der nächste nach.
  return at >= 0 && at < keys.length ? at : Math.min(index, Math.max(keys.length - 1, 0));
};

/** Welcher der Sätze gerade dran ist. Er bleibt es auch, wenn sich die Reihenfolge ändert. */
export function useLine(keys: readonly string[]): number {
  return placeOf(keys, store.use(({ key }) => key), store.use(({ index }) => index));
}
export const useRound = () => store.use(({ round }) => round);
export const useTalkative = () => store.use(({ keys }) => keys.length > 1);

export const announce = (keys: readonly string[]) => store.set({ keys });

/** Der nächste Satz, nach dem letzten wieder der erste. */
export function turnPage(by: 1 | -1 = 1) {
  const { keys, key, index, round } = store.get();
  if (keys.length < 2) return;
  const next = (placeOf(keys, key, index) + by + keys.length) % keys.length;
  store.set({ key: keys[next], index: next, round: round + 1 });
}
