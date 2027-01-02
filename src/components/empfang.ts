"use client";

/**
 * Erreichen wir den Server gerade? Vor jedem `router.refresh()` zu fragen: Ohne
 * Empfang lüde der Router sonst die ganze Seite neu, und im Laden stünde man
 * mit einer Fehlerseite vor dem Regal.
 */
export async function reachable(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    return (await fetch("/api/gesund", { cache: "no-store", signal: AbortSignal.timeout(4000) })).ok;
  } catch {
    return false;
  }
}
