"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";

import { clearChat, takeBackReceipt } from "@/aktionen";
import type { ChatEvent } from "@/app/api/gespraech/route";
import { Icon } from "@/components/icon";
import { changeRunning, notify } from "@/components/laeuft";
import { Logo } from "@/components/logo";
import { Act } from "@/components/tun";
import { parseAnswer, pieces, type Block } from "@/lib/antwort";
import type { ChatMessage } from "@/lib/aufgaben";
import type { Receipt } from "@/lib/zurueck";

type Turn = { text: string; reply: string; receipts: Receipt[] };

const LOST = "Die Verbindung ist abgerissen. Damon arbeitet weiter, schau gleich noch einmal nach.";

/**
 * Das Gespräch über die ganze Breite. Die eigene Nachricht steht sofort da, die
 * Antwort erscheint Wort für Wort, und was Damon dabei tut, steht als Quittung
 * darunter – mit dem Weg zurück.
 */
export function Chat({
  messages,
  ready,
  maxLength,
  ideas,
  start,
  children,
}: {
  messages: ChatMessage[];
  ready: boolean;
  maxLength: number;
  ideas: string[];
  /** Kommt von einem Knopf wie „Hilf mir dabei“ und geht gleich los. */
  start?: string;
  /** Was dasteht, solange noch nichts gesagt ist. */
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [turn, setTurn] = useState<Turn | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const send = useCallback(
    async (text: string) => {
      setBusy(true);
      setTurn({ text, reply: "", receipts: [] });
      changeRunning(1);
      let problem: string | null = null;
      try {
        problem = await talk(text, (change) => setTurn((now) => now && change(now)));
      } catch {
        problem = LOST;
      }
      changeRunning(-1);
      setBusy(false);
      if (problem) notify({ text: problem, error: true });
      // Beides zusammen: Der Entwurf verschwindet erst, wenn die gespeicherte Antwort da ist.
      startTransition(() => {
        router.refresh();
        setTurn(null);
      });
    },
    [router]
  );

  const begun = useRef(false);
  useEffect(() => {
    if (!start || !ready || begun.current) return;
    begun.current = true;
    // Aus der Adresse nehmen, sonst fragte jedes Neuladen noch einmal.
    window.history.replaceState(null, "", "/chat");
    void send(start);
  }, [start, ready, send]);

  const length = messages.length + (turn ? 1 : 0);
  const written = turn ? turn.reply.length + turn.receipts.length : 0;
  useEffect(() => {
    if (length > 0) end.current?.scrollIntoView({ block: "end" });
  }, [length, written]);

  const empty = length === 0;
  return (
    <section className="gespraech">
      <header>
        <span className={busy ? "denkt" : undefined}><Logo size={36} /></span>
        <p><strong>Damon</strong><small aria-live="polite">{busy ? "denkt nach …" : ready ? "ist da" : "braucht noch einen Schlüssel"}</small></p>
        {messages.length > 0 && !busy && <Act action={clearChat} className="textknopf">Leeren</Act>}
      </header>

      {empty ? (
        <div className="empfang">
          {children}
          {ready && (
            <ul className="anfaenge">
              {ideas.map((idea) => (
                <li key={idea}><button type="button" onClick={() => void send(idea)}>{idea}<Icon name="weiter" size={18} /></button></li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <ol className="verlauf" aria-label="Gespräch">
          {messages.map(({ id, role, text, receipts }) =>
            role === "user" ? (
              <li key={id} className="von-dir"><p>{text}</p></li>
            ) : (
              <li key={id} className="von-damon"><Answer text={text} /><Receipts receipts={receipts} messageId={id} /></li>
            )
          )}
          {turn && (
            <>
              <li className="von-dir neu"><p>{turn.text}</p></li>
              <li className="von-damon neu" aria-live="polite">
                {turn.reply.trim() && <Answer text={turn.reply} />}
                <Receipts receipts={turn.receipts} />
                {busy && <p className="tippt" aria-label="Damon schreibt"><i /><i /><i /></p>}
              </li>
            </>
          )}
        </ol>
      )}
      <div ref={end} className="ende" />

      {ready && (
        <form
          ref={form}
          className="schreiben"
          onSubmit={(event) => {
            event.preventDefault();
            const text = field.current?.value.trim();
            if (!text || busy) return;
            field.current!.value = "";
            void send(text);
          }}
        >
          <textarea
            ref={field}
            rows={1}
            maxLength={maxLength}
            aria-label="Nachricht an Damon"
            placeholder="Schreib Damon"
            enterKeyHint="send"
            onKeyDown={(event) => {
              // Am Handy macht Enter eine neue Zeile, dort ist der Knopf nah.
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              if (matchMedia("(pointer: coarse)").matches) return;
              event.preventDefault();
              form.current?.requestSubmit();
            }}
          />
          {/* Nähme der Knopf dem Feld den Fokus, rutschte er unter dem Finger weg: Dann kommt die Leiste zurück. */}
          <button className="rund" disabled={busy} aria-label="Senden" onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}>
            <Icon name="senden" />
          </button>
        </form>
      )}
    </section>
  );
}

/** Schickt die Nachricht und liest die Antwort Zeile für Zeile. Rückgabe: was schiefging, sonst `null`. */
async function talk(text: string, update: (change: (now: Turn) => Turn) => void): Promise<string | null> {
  const response = await fetch("/api/gespraech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!response.ok || !response.body) {
    const answer = (await response.json().catch(() => null)) as { fehler?: string } | null;
    return answer?.fehler ?? LOST;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return LOST;
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const event = JSON.parse(line) as ChatEvent;
      if (event.art === "ende") return null;
      if (event.art === "fehler") return event.text;
      if (event.art === "text") update((now) => ({ ...now, reply: now.reply + event.text }));
      if (event.art === "quittungen") update((now) => ({ ...now, receipts: event.quittungen }));
    }
  }
}

function Inline({ text }: { text: string }) {
  return pieces(text).map(({ text: part, href }, index) =>
    href ? <a key={index} href={href} target="_blank" rel="noopener noreferrer">{part}</a> : part
  );
}

function Answer({ text }: { text: string }) {
  return parseAnswer(text).map((block, index) => <AnswerBlock key={index} block={block} />);
}

function AnswerBlock({ block }: { block: Block }) {
  if (block.kind === "absatz") return <p><Inline text={block.text} /></p>;
  if (block.kind === "entwurf") return <Draft text={block.text} open={block.open} />;
  const List = block.ordered ? "ol" : "ul";
  return <List>{block.items.map((item, index) => <li key={index}><Inline text={item} /></li>)}</List>;
}

/** Ein fertiger Text. Verschicken muss ihn der Mensch, aber nicht abtippen. */
function Draft({ text, open }: { text: string; open: boolean }) {
  const [copied, setCopied] = useState(false);
  // Der Server weiss nicht, ob das Gerät teilen kann.
  const canShare = useSyncExternalStore(() => () => undefined, () => "share" in navigator, () => false);
  return (
    <div className="entwurf">
      <p>{text}</p>
      {!open && (
        <div className="reihe">
          <button
            type="button"
            className="knopf klein"
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            <Icon name={copied ? "haken" : "kopieren"} size={18} />{copied ? "Kopiert" : "Kopieren"}
          </button>
          {canShare && (
            <button type="button" className="knopf klein leise" onClick={() => void navigator.share({ text }).catch(() => undefined)}>
              <Icon name="teilen" size={18} />Teilen
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Receipts({ receipts, messageId }: { receipts: readonly Receipt[]; messageId?: number }) {
  if (receipts.length === 0) return null;
  return (
    <ul className="quittungen">
      {receipts.map(({ text, undo, undone }, index) => (
        <li key={index} className={undone ? "zurueckgenommen" : undefined}>
          <Icon name={undone ? "zurueck" : "haken"} size={18} />
          <span>{text}</span>
          {undo && !undone && messageId !== undefined && (
            <Act action={takeBackReceipt.bind(null, messageId, index)} className="textknopf" label={`${text}: rückgängig`} quiet>Rückgängig</Act>
          )}
        </li>
      ))}
    </ul>
  );
}
