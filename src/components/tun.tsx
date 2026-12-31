"use client";

import { useTransition } from "react";

import { LEAVE_MS, pause, perform } from "@/components/laeuft";
import type { Outcome } from "@/lib/handeln";

/**
 * Ein Knopf, der etwas tut. Server-Seiten geben ihm die Aktion gebunden mit:
 * `action={completeTask.bind(null, quelle, id)}`. Er bleibt gesperrt, bis der neue
 * Stand da ist, und lässt sich so nicht doppelt drücken.
 */
export function Act({
  action,
  children,
  className = "knopf",
  label,
  celebrate = false,
  leaves = celebrate,
  quiet = false,
  before,
  after,
}: {
  action: () => Promise<Outcome>;
  children: React.ReactNode;
  className?: string;
  label?: string;
  /** Hakt etwas ab: Damon springt, das Handy tippt kurz an. */
  celebrate?: boolean;
  /** Danach verschwindet etwas. Der neue Stand wartet dann, bis der Abgang zu sehen war. */
  leaves?: boolean;
  quiet?: boolean;
  before?: () => void;
  after?: () => void;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      aria-label={label}
      onClick={() => {
        before?.();
        if (celebrate) navigator.vibrate?.(12);
        const shown = leaves ? pause(LEAVE_MS) : null;
        start(async () => {
          if (await perform(action, { celebrate, quiet })) after?.();
          await shown;
        });
      }}
    >
      {children}
    </button>
  );
}
