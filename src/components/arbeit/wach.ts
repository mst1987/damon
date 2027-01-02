"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Der Bildschirm bleibt an, solange Damon neben dem Arbeitsplatz liegt. Mehr als
 * das kann eine Webseite nicht: Es gilt nur, solange sie zu sehen ist, nur über
 * HTTPS, und bei schwachem Akku darf das Handy es ablehnen. Ob das Ladekabel
 * steckt, sagt nur Chrome; wo man es nicht weiss, gilt der Schalter allein.
 */
type Battery = EventTarget & { charging: boolean };
const KEY = "damon.wach", HEARD = "damon-wach";
const watch = (tell: () => void) => { addEventListener(HEARD, tell); return () => removeEventListener(HEARD, tell); };
const wanted = () => { try { return localStorage.getItem(KEY) === "an"; } catch { return false; } };
export const canStayAwake = () => typeof navigator !== "undefined" && "wakeLock" in navigator;

/** `here`: Gerade ist Arbeitszeit, und man sieht das Arbeitszimmer. `holds` sagt, ob er wirklich an bleibt. */
export function useAwake(here: boolean): { can: boolean; on: boolean; holds: boolean; set: (on: boolean) => void } {
  const on = useSyncExternalStore(watch, wanted, () => false), can = useSyncExternalStore(watch, canStayAwake, () => false), [holds, setHolds] = useState(false);
  useEffect(() => {
    if (!here || !on || !canStayAwake()) return;
    let lock: WakeLockSentinel | null = null, battery: Battery | null = null, over = false, asking = false;
    const ask = async () => {
      const should = !over && document.visibilityState === "visible" && battery?.charging !== false;
      if (!should) { await lock?.release().catch(() => undefined); return; }
      if (lock || asking) return;
      asking = true;
      try { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; if (!over) setHolds(false); }); if (over) void lock.release(); else setHolds(true); } catch { setHolds(false); } finally { asking = false; }
    };
    void (navigator as Navigator & { getBattery?: () => Promise<Battery> }).getBattery?.().then((one) => { if (over) return; battery = one; one.addEventListener("chargingchange", ask); void ask(); }, () => undefined);
    void ask(); document.addEventListener("visibilitychange", ask);
    return () => { over = true; document.removeEventListener("visibilitychange", ask); battery?.removeEventListener("chargingchange", ask); void lock?.release().catch(() => undefined); setHolds(false); };
  }, [here, on]);
  const set = (next: boolean) => { try { localStorage.setItem(KEY, next ? "an" : "aus"); } catch { /* Ohne Speicher bleibt der Schalter aus. */ } dispatchEvent(new Event(HEARD)); };
  return { can, on, holds, set };
}
