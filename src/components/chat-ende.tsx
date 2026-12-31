"use client";

import { useEffect, useRef } from "react";

/** Springt zur neuesten Nachricht, sobald eine dazukommt. */
export function ChatEnd({ count }: { count: number }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (count > 0) end.current?.scrollIntoView({ block: "end" });
  }, [count]);
  return <div ref={end} />;
}
