"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";

import type { FormState } from "@/aktionen";
import { changeRunning } from "@/components/laeuft";

/** Der Absende-Knopf. Meldet, dass etwas läuft, und lässt sich nicht doppelt drücken. */
export function Submit({
  children,
  className = "knopf",
  label,
  pendingText,
}: {
  children: React.ReactNode;
  className?: string;
  label?: string;
  /** Steht auf dem Knopf, solange es läuft – für alles, was länger dauert. */
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!pending) return;
    changeRunning(1);
    return () => changeRunning(-1);
  }, [pending]);

  return (
    <button type="submit" className={className} disabled={pending} aria-label={label}>
      {pending && pendingText ? pendingText : children}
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
