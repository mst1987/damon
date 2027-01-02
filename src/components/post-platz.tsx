"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import type { PostDesk } from "@/wohnung/posttisch";

/** Erst wer das Zimmer betritt, lädt es, und mit ihm die Post. */
const PostRoom = dynamic(() => import("@/components/post-zimmer").then((all) => all.PostRoom), { ssr: false });

/** Legt die Post auf den Tisch, den die Wohnung dafür hinstellt. Einmal geholt, bleibt sie dort liegen, auch wenn wir hinausgehen. */
export function PostPlace({ desk }: { desk: PostDesk }) {
  const view = useSyncExternalStore(desk.watch, desk.view, desk.view);
  const [been, setBeen] = useState(view.here);
  if (view.here && !been) setBeen(true);
  return been ? createPortal(<PostRoom view={view} onScene={desk.lay} />, desk.host) : null;
}
