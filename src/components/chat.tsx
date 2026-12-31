"use client";

import { useActionState, useEffect, useOptimistic, useRef } from "react";

import { sendMessage } from "@/aktionen";
import { changeRunning } from "@/components/laeuft";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import type { ChatMessage } from "@/lib/aufgaben";

const IDEAS = ["Plane meinen Tag", "Was liegt schon zu lange?", "Ich brauche eine Pause um drei", "Setz Milch und Brot auf die Liste"];

/** Das Gespräch. Die eigene Nachricht steht sofort da, Damon tippt, bis die Antwort kommt. */
export function Chat({ messages, ready, maxLength }: { messages: ChatMessage[]; ready: boolean; maxLength: number }) {
  const [state, submit, pending] = useActionState(sendMessage, {});
  const [shown, addShown] = useOptimistic(messages, (all, text: string) => [
    ...all,
    { id: -1, role: "user" as const, text },
  ]);
  const end = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (shown.length > 0) end.current?.scrollIntoView({ block: "end" });
  }, [shown.length, pending]);
  useEffect(() => {
    if (!pending) return;
    changeRunning(1);
    return () => changeRunning(-1);
  }, [pending]);

  const send = (data: FormData) => {
    const text = String(data.get("text") ?? "").trim();
    if (!text) return;
    addShown(text);
    submit(data);
  };

  return (
    <>
      {shown.length > 0 && (
        <ol className="verlauf" aria-label="Gespräch" aria-live="polite">
          {shown.map((entry, index) => (
            <li key={entry.id === -1 ? `neu-${index}` : entry.id} className={entry.role === "user" ? "von-dir" : "von-damon"}>
              {entry.role === "assistant" && <Logo size={30} />}
              <p>{entry.text}</p>
            </li>
          ))}
          {pending && (
            <li className="von-damon">
              <Logo size={30} />
              <p className="tippt" aria-label="Damon denkt nach"><i /><i /><i /></p>
            </li>
          )}
        </ol>
      )}
      <div ref={end} className="ende" />
      {ready && (
        <div className="unten">
          {state.error && <p role="alert" className="fehler">{state.error}</p>}
          {shown.length === 0 && (
            <div className="reihe ideen">
              {IDEAS.map((idea) => (
                <form key={idea} action={send}>
                  <input type="hidden" name="text" value={idea} />
                  <button className="chip">{idea}</button>
                </form>
              ))}
            </div>
          )}
          <form ref={form} action={send} className="schreiben">
            <textarea
              name="text"
              required
              rows={1}
              maxLength={maxLength}
              aria-label="Nachricht an Damon"
              placeholder="Schreib Damon"
              onKeyDown={(event) => {
                // Am Handy macht Enter eine neue Zeile, dort ist der Knopf nah.
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                if (matchMedia("(pointer: coarse)").matches) return;
                event.preventDefault();
                form.current?.requestSubmit();
              }}
            />
            <button className="rund" disabled={pending} aria-label="Senden"><Icon name="senden" size={22} /></button>
          </form>
        </div>
      )}
    </>
  );
}
