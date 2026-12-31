import type { Metadata } from "next";

import { login } from "@/aktionen";
import { Damon } from "@/components/damon";
import { ActionForm, Submit } from "@/components/formular";
import { Wordmark } from "@/components/logo";

export const metadata: Metadata = { title: "Anmelden" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="anmelden">
      <Damon mood="bereit" />
      <h1><Wordmark /></h1>
      <ActionForm action={login}>
        <label>
          Passwort
          <input type="password" name="passwort" required autoFocus autoComplete="current-password" />
        </label>
        <Submit className="knopf gross">Anmelden</Submit>
      </ActionForm>
    </main>
  );
}
