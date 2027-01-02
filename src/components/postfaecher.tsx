"use client";

import { useRef, useTransition } from "react";

import { perform } from "@/components/laeuft";
import type { Outcome } from "@/lib/handeln";
import type { ProtectKind } from "@/lib/post-ablage";
import { QUESTIONS } from "@/lib/post-fragen";
import { addMailbox, protectSender, setFamilyNames } from "@/post-aktionen";

/** Ein Postfach anmelden. Das Passwort geht einmal zum Server und steht danach nirgends mehr im Browser. */
export function MailboxForm() {
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      className="postfeld"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        start(async () => {
          const ok = await perform(() => addMailbox({ address: String(fields.get("adresse")), password: String(fields.get("passwort")) }));
          if (ok) form.current?.reset();
        });
      }}
    >
      <label>
        Adresse
        <input type="email" name="adresse" required maxLength={200} autoComplete="off" placeholder="endet auf @web.de oder @gmail.com" />
      </label>
      <label>
        App-Passwort
        <input type="password" name="passwort" required maxLength={200} autoComplete="new-password" />
      </label>
      <button className="knopf" disabled={pending}>{pending ? "Ich melde mich an" : "Anmelden"}</button>
    </form>
  );
}

/** Ein Feld mit beschriftetem Knopf. Was eingetragen ist, steht danach in der Liste darüber; `kept` bleibt dagegen im Feld stehen. */
function OneField({ label, button, placeholder, kept, run }: { label: string; button: string; placeholder?: string; kept?: string; run: (text: string) => Promise<Outcome> }) {
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      className="postfeld"
      onSubmit={(event) => {
        event.preventDefault();
        const entry = String(new FormData(event.currentTarget).get("eintrag"));
        start(async () => {
          if ((await perform(() => run(entry))) && kept === undefined) form.current?.reset();
        });
      }}
    >
      <label>
        {label}
        <input type="text" name="eintrag" required={kept === undefined} maxLength={200} defaultValue={kept} autoComplete="off" autoCapitalize={kept === undefined ? "none" : "words"} placeholder={placeholder} />
      </label>
      <button className="knopf klein leise" disabled={pending}>{button}</button>
    </form>
  );
}

export const ProtectForm = ({ kind, ...field }: { kind: ProtectKind; label: string; button: string; placeholder: string }) => <OneField {...field} run={(text) => protectSender(text, kind)} />;

export const NamesForm = ({ names }: { names: string }) => <OneField label={QUESTIONS.familie.label} placeholder={QUESTIONS.familie.placeholder} button="Namen merken" kept={names} run={setFamilyNames} />;
