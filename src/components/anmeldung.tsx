"use client";

import { useActionState } from "react";

import { login } from "@/aktionen";

export function LoginForm({ next }: { next: string }) {
  const [state, submit, pending] = useActionState(login, {});
  return (
    <form action={submit}>
      <input type="hidden" name="weiter" value={next} />
      <label>
        Passwort
        <input type="password" name="passwort" required autoFocus autoComplete="current-password" />
      </label>
      {state.error && <p role="alert" className="fehler">{state.error}</p>}
      <button className="knopf haupt" disabled={pending}>Anmelden</button>
    </form>
  );
}
