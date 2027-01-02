"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import type { WorkBook } from "@/lib/arbeit-daten";
import type { DayDesk } from "@/wohnung/arbeitstisch";

const DayRoom = dynamic(() => import("@/components/arbeit/zimmer").then((all) => all.DayRoom), { ssr: false });

/** Legt den Tagesplan auf den Tisch im Arbeitszimmer. Er kommt gleich mit der Wohnung: Auch von oben hängt der Tag an der Wand. */
export function DayPlace({ desk, given }: { desk: DayDesk; given: WorkBook }) {
  const view = useSyncExternalStore(desk.watch, desk.view, desk.view);
  return createPortal(<DayRoom desk={desk} view={view} given={given} />, desk.host);
}
