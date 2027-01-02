"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import type { WorkDesk } from "@/wohnung/werktisch";

/** Erst wer das Zimmer betritt, lädt es, und mit ihm die Tickets. */
const ProjectsRoom = dynamic(() => import("@/components/projekte/zimmer").then((all) => all.ProjectsRoom), { ssr: false });

/** Legt die Tickets auf den Tisch, den die Wohnung dafür hinstellt. Einmal geholt, bleiben sie dort, auch wenn wir hinausgehen. */
export function ProjectsPlace({ desk }: { desk: WorkDesk }) {
  const view = useSyncExternalStore(desk.watch, desk.view, desk.view);
  const [been, setBeen] = useState(view.here);
  if (view.here && !been) setBeen(true);
  return been ? createPortal(<ProjectsRoom view={view} onScene={desk.lay} />, desk.host) : null;
}
