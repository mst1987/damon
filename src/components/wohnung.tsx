"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { runCall } from "@/aktionen";
import { changeRunning, OFFLINE, perform } from "@/components/laeuft";
import { LOST, talk } from "@/components/strom";
import { needsPage, plainAnswer } from "@/lib/antwort";
import { ROOMS } from "@/lib/raeume";
import { formatDay } from "@/lib/zeit";
import type { Receipt } from "@/lib/zurueck";
import type { Bridge, Call, Headline, Home as Drawn, HomeState, RoomName, Said, Slip } from "@/wohnung/vertrag";

/**
 * Die Wohnung auf dem ganzen Bildschirm. Gezeichnet wird sie in `wohnung/` und
 * erst bei Bedarf geladen; hier bekommt sie ihren Stand und die Wege zurück in
 * die App. Was geschehen ist, sagt Damon dort selbst, deshalb meldet `perform`
 * hier nichts. Kann das Gerät sie nicht zeichnen, bleibt die Liste.
 */
export function Home({ state }: { state: HomeState }) {
  const router = useRouter();
  const place = useRef<HTMLDivElement>(null);
  const drawn = useRef<Drawn | null>(null);
  const latest = useRef(state);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    latest.current = state;
    drawn.current?.update(state);
  }, [state]);

  // Nur wenn die Adresse ein anderes Zimmer nennt: Sonst holte jede Auffrischung einen zurück.
  const { room, focus } = state;
  useEffect(() => {
    drawn.current?.show(room);
  }, [room]);

  // Der gesuchte Zettel liegt jetzt vorn. Aus der Adresse nehmen, sonst läge er nach jedem Neuladen wieder da.
  useEffect(() => {
    if (focus) window.history.replaceState(null, "", room === "heute" ? "/" : `/?zimmer=${room}`);
  }, [focus, room]);

  useEffect(() => {
    // Jeder Anlauf bekommt sein eigenes Element. Im Strict Mode baut der zweite schon, während der erste noch lädt.
    const host = document.createElement("div");
    host.className = "wohnung-leinwand";
    place.current!.append(host);
    let gone = false;

    const first = latest.current;
    void import("@/wohnung/wohnung")
      .then(({ mount }) => (gone ? null : mount(host, first, bridgeFor(router))))
      .then((home) => {
        if (!home) return;
        if (gone) return home.stop();
        drawn.current = home;
        if (latest.current !== first) home.update(latest.current);
        if (latest.current.room !== first.room) home.show(latest.current.room);
      })
      .catch((error: unknown) => {
        console.error("wohnung:", error);
        if (!gone) setFailed(true);
      });

    return () => {
      gone = true;
      drawn.current?.stop();
      drawn.current = null;
      host.remove();
    };
  }, [router]);

  return (
    <main className="wohnung-platz">
      <Spoken state={state} onRoom={(name) => {
        if (!drawn.current) return false;
        drawn.current.show(name);
        // Damit auch die Liste wieder verschwindet: Sie ist nur offen, solange der Fokus darin liegt.
        place.current?.focus();
        return true;
      }} />
      <div ref={place} className="wohnung-rahmen" tabIndex={-1} hidden={failed} />
      {failed && (
        <div className="wohnung-ersatz">
          <h2>Meine Wohnung lässt sich hier nicht zeichnen.</h2>
          <p>Dein Tag ist trotzdem da, als Liste.</p>
          <Link className="knopf" href="/liste">Zur Liste</Link>
        </div>
      )}
    </main>
  );
}

// --- Die Wege zurück in die App ----------------------------------------------

function bridgeFor(router: ReturnType<typeof useRouter>): Bridge {
  return {
    async run(call: Call): Promise<Said> {
      let said: Said = { ok: false, text: OFFLINE };
      await perform(
        async () => {
          said = await runCall(call);
          return said.ok ? { ok: true, text: said.text, undo: said.undo } : { ok: false, error: said.text };
        },
        { silent: true, celebrate: call.do === "complete" }
      );
      return said;
    },

    async ask(text, onText): Promise<Said> {
      let reply = "";
      let receipts: readonly Receipt[] = [];
      let problem: string | null = null;
      changeRunning(1);
      try {
        problem = await talk(text, (piece) => {
          if (piece.art === "quittungen") receipts = piece.quittungen;
          else onText(plainAnswer((reply += piece.text)));
        });
      } catch {
        problem = LOST;
      }
      changeRunning(-1);
      // Anders als eine Server Action frischt das Gespräch die Seite nicht von selbst auf.
      router.refresh();
      if (problem) return { ok: false, text: problem };
      const [receipt] = receipts;
      return {
        ok: true,
        text: plainAnswer(reply) || receipts.map((entry) => entry.text).join(". ") || "Erledigt.",
        // Hat er mehreres getan, stehen die Wege zurück einzeln im Gespräch.
        ...(receipts.length === 1 && receipt.undo && { undo: receipt.undo }),
        ...((receipts.length > 1 || needsPage(reply)) && { replies: [{ label: "Im Gespräch ansehen", href: "/chat" }] }),
      };
    },

    async news(): Promise<readonly Headline[]> {
      try {
        const response = await fetch("/api/nachrichten");
        return response.ok ? ((await response.json()) as { meldungen: Headline[] }).meldungen : [];
      } catch {
        return [];
      }
    },

    go(href) {
      if (/^https?:\/\//.test(href)) window.open(href, "_blank", "noopener,noreferrer");
      else router.push(href);
    },
  };
}

// --- Zum Vorlesen ------------------------------------------------------------

const line = ({ title, head, note, done, late }: Slip) =>
  [title, head, note, done ? "geschafft" : late && "überfällig"].filter(Boolean).join(", ");

/**
 * Der Tag als echte Liste und die Zimmer als Verweise. Zu sehen ist das erst,
 * wenn jemand mit der Tastatur hineingeht; Vorlesehilfen finden es immer.
 */
function Spoken({ state, onRoom }: { state: HomeState; onRoom: (room: RoomName) => boolean }) {
  return (
    <div className="wohnung-vorlesen">
      <h1>Damons Wohnung, {formatDay(state.now.day)}</h1>
      <nav aria-label="Zimmer">
        <ul>
          {(Object.keys(ROOMS) as RoomName[]).map((name) => (
            <li key={name}>
              <Link href={name === "heute" ? "/" : `/?zimmer=${name}`} prefetch={false} onClick={(event) => { if (onRoom(name)) event.preventDefault(); }}>{ROOMS[name]}</Link>
            </li>
          ))}
          <li><Link href="/liste" prefetch={false}>Dein Tag als Liste</Link></li>
        </ul>
      </nav>
      <h2>Heute</h2>
      {state.today.length > 0 ? (
        <ul>{state.today.map((slip) => <li key={slip.id}>{line(slip)}</li>)}</ul>
      ) : (
        <p>Heute steht nichts an.</p>
      )}
    </div>
  );
}
