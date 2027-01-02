"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";

import { choosePaper, runCall } from "@/aktionen";
import { DayPlace } from "@/components/arbeit/platz";
import { Holds } from "@/components/haelt";
import { enterShop, ShopPlace, useCart, type Cart } from "@/components/laden";
import { changeRunning, OFFLINE, perform } from "@/components/laeuft";
import { PostPlace } from "@/components/post-platz";
import { ProjectsPlace } from "@/components/projekte/platz";
import { LOST, talk } from "@/components/strom";
import { needsPage, plainAnswer } from "@/lib/antwort";
import type { WorkBook } from "@/lib/arbeit-daten";
import type { MealBook } from "@/lib/essen";
import type { Football } from "@/lib/fussball-regeln";
import { ROOMS } from "@/lib/raeume";
import { formatDay } from "@/lib/zeit";
import { atHome } from "@/lib/zettel";
import type { Paper } from "@/lib/zeitung-regeln";
import type { Receipt } from "@/lib/zurueck";
import type { DayDesk } from "@/wohnung/arbeitstisch";
import type { Home as Drawn } from "@/wohnung/heim";
import type { PostDesk } from "@/wohnung/posttisch";
import type { Bridge, Call, Headline, HomeState, RoomName, Said, Slip, Tray } from "@/wohnung/vertrag";
import type { WorkDesk } from "@/wohnung/werktisch";

/**
 * Die Wohnung auf dem ganzen Bildschirm. Gezeichnet wird sie in `wohnung/` und
 * erst bei Bedarf geladen; hier bekommt sie ihren Stand und die Wege zurück in
 * die App. Was geschehen ist, sagt Damon dort selbst, deshalb meldet `perform`
 * hier nichts. Kann das Gerät sie nicht zeichnen, bleibt die Liste.
 */
export function Home({ state, work: book }: { state: HomeState; /** Der Arbeitstag. Er bleibt im Arbeitszimmer. */ work: WorkBook }) {
  const router = useRouter();
  const place = useRef<HTMLDivElement>(null);
  const drawn = useRef<Drawn | null>(null);
  /** Was unten zum Abarbeiten liegt. Den Platz dafür baut die Zeichnung, deshalb kommt beides zusammen. */
  const [desk, setDesk] = useState<{ tray: Tray; Place: ComponentType<{ tray: Tray }> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [post, setPost] = useState<PostDesk | null>(null);
  const [work, setWork] = useState<WorkDesk | null>(null);
  const [day, setDay] = useState<DayDesk | null>(null);
  const cart = useCart(state);
  const bridge = useMemo(() => bridgeFor(router, cart), [router, cart]);

  // `/?ort=laden`: Dann liegt der Laden darüber. Wer so hereinkommt, braucht die Wohnung erst danach.
  const inShop = useSearchParams().get("ort") === "laden";
  const covered = useRef(false);
  const [wanted, setWanted] = useState(!inShop);
  if (!inShop && !wanted) setWanted(true);
  useEffect(() => {
    if (inShop) return;
    covered.current = false;
    drawn.current?.pause(false);
  }, [inShop]);

  useEffect(() => cart.watch((next) => drawn.current?.update(next)), [cart]);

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
    if (!wanted) return;
    // Jeder Anlauf bekommt sein eigenes Element. Im Strict Mode baut der zweite schon, während der erste noch lädt.
    const host = document.createElement("div");
    host.className = "wohnung-leinwand";
    place.current!.append(host);
    let gone = false;

    const first = cart.now();
    void Promise.all([import("@/wohnung/wohnung"), import("@/components/zettel/ablage")])
      .then(async ([{ mount }, { TrayPlace }]) => {
        if (gone) return;
        const home = await mount(host, first, bridge);
        if (gone) return home.stop();
        drawn.current = home;
        setPost(home.post);
        setWork(home.work);
        setDay(home.day);
        setDesk({ tray: home.tray, Place: TrayPlace });
        const now = cart.now();
        if (now !== first) home.update(now);
        if (now.room !== first.room) home.show(now.room);
        home.pause(covered.current);
        // Der Laden liegt schon bereit, bevor man hineingeht: Dort ist der Empfang oft schlecht.
        setTimeout(() => void import("@/wohnung/laden").catch(() => {}), 5000);
      })
      .catch((error: unknown) => {
        console.error("wohnung:", error);
        if (!gone) setFailed(true);
      });

    return () => {
      gone = true;
      setDesk(null);
      setPost(null);
      setWork(null);
      setDay(null);
      drawn.current?.stop();
      drawn.current = null;
      host.remove();
    };
  }, [bridge, cart, wanted]);

  return (
    <main className="wohnung-platz">
      {!inShop && <Spoken state={state} onRoom={(name) => {
        if (!drawn.current) return false;
        drawn.current.show(name);
        // Damit auch die Liste wieder verschwindet: Sie ist nur offen, solange der Fokus darin liegt.
        place.current?.focus();
        return true;
      }} />}
      <div ref={place} className="wohnung-rahmen" tabIndex={-1} hidden={failed} />
      {post && <Holds what="Die Post"><PostPlace desk={post} /></Holds>}
      {work && <Holds what="Die Projekte"><ProjectsPlace desk={work} /></Holds>}
      {day && <Holds what="Der Arbeitstag"><DayPlace desk={day} given={book} /></Holds>}
      {desk && <Holds what="Die Liste"><desk.Place tray={desk.tray} /></Holds>}
      {failed && (
        <div className="wohnung-ersatz">
          <h2>Meine Wohnung lässt sich hier nicht zeichnen.</h2>
          <p>Dein Tag ist trotzdem da, als Liste.</p>
          <Link className="knopf" href="/liste">Zur Liste</Link>
        </div>
      )}
      {inShop && <ShopPlace cart={cart} run={bridge.run} onOpen={() => { covered.current = true; drawn.current?.pause(true); }} />}
    </main>
  );
}

// --- Die Wege zurück in die App ----------------------------------------------

function bridgeFor(router: ReturnType<typeof useRouter>, cart: Cart): Bridge {
  return {
    async run(call: Call): Promise<Said> {
      // Haken im Einkauf gehen auch ohne Empfang nicht verloren.
      if (call.do === "cart") return cart.mark(call.id, call.cart);
      if (call.do === "clearCart") return cart.clear();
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

    async paper(): Promise<Paper | null> {
      try {
        const response = await fetch("/api/zeitung");
        return response.ok ? ((await response.json()) as Paper) : null;
      } catch {
        return null;
      }
    },

    async football(): Promise<Football | null> {
      try {
        const response = await fetch("/api/fussball");
        return response.ok ? ((await response.json()) as { fussball: Football | null }).fussball : null;
      } catch {
        return null;
      }
    },

    async meals(): Promise<MealBook | null> {
      try {
        const response = await fetch("/api/essen");
        return response.ok ? ((await response.json()) as MealBook) : null;
      } catch {
        return null;
      }
    },

    async choose(choice): Promise<boolean> {
      try {
        return (await choosePaper(choice)).ok;
      } catch {
        return false;
      }
    },

    go(href) {
      if (/^https?:\/\//.test(href)) window.open(href, "_blank", "noopener,noreferrer");
      else router.push(href);
    },

    shop: enterShop,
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
  const today = atHome(state);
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
      {today.length > 0 ? (
        <ul>{today.map((slip) => <li key={slip.id}>{line(slip)}</li>)}</ul>
      ) : (
        <p>Heute steht nichts an.</p>
      )}
    </div>
  );
}
