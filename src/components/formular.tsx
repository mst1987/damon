"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

import type { FormState } from "@/aktionen";
import { changeRunning, cheer } from "@/components/laeuft";

/** Der Absende-Knopf. Meldet, dass etwas läuft, und lässt sich nicht doppelt drücken. */
export function Submit({
  children,
  className = "knopf",
  label,
  celebrate = false,
}: {
  children: React.ReactNode;
  className?: string;
  label?: string;
  /** Hakt etwas ab: Verschwindet der Knopf danach, hat es geklappt und Damon springt. */
  celebrate?: boolean;
}) {
  const { pending } = useFormStatus();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!pending) return;
    const element = button.current;
    changeRunning(1);
    return () => {
      changeRunning(-1);
      if (celebrate) setTimeout(() => { if (!element?.isConnected) cheer(); });
    };
  }, [pending, celebrate]);

  return (
    <button ref={button} type="submit" className={className} disabled={pending} aria-label={label}>
      {children}
    </button>
  );
}

/** Ein Formular, dessen Fehler dort steht, wo man ihn behebt. */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, submit] = useActionState(action, {});
  return (
    <form action={submit} className={className}>
      {children}
      {state.error && (
        <p role="alert" className="fehler">
          {state.error}
        </p>
      )}
    </form>
  );
}
