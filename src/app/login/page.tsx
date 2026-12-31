import type { Metadata } from "next";

import { login } from "@/aktionen";
import { Stage } from "@/components/buehne";
import { ActionForm, Submit } from "@/components/formular";
import { Wordmark } from "@/components/logo";
import { phaseOf } from "@/lib/buehne";
import { nowLocal } from "@/lib/zeit";

export const metadata: Metadata = { title: "Anmelden" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const { time } = nowLocal();
  return (
    <main className="anmelden">
      <Stage mood="bereit" phase={phaseOf(time)} time={time} line={false}>
        <h1><Wordmark /></h1>
        <ActionForm action={login}>
          <label>
            Passwort
            <input type="password" name="passwort" required autoFocus autoComplete="current-password" />
          </label>
          <Submit className="knopf gross">Anmelden</Submit>
        </ActionForm>
      </Stage>
    </main>
  );
}
