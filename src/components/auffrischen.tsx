"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { reachable } from "@/components/empfang";

/** Hält „jetzt dran“ aktuell: jede Minute und bei der Rückkehr in die App. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      // Wer gerade tippt, soll nicht gestört werden.
      if (document.activeElement?.matches("input, select, textarea")) return;
      void reachable().then((yes) => { if (yes) router.refresh(); });
    };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
