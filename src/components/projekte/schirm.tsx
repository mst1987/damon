"use client";

import { useEffect, useRef, useState } from "react";

import { Ding } from "@/components/ding";
import { beside, groupsOf, shownIn, signOf, ticketsIn, typingFor, waitsIn, withMore } from "@/components/projekte/stand";
import { Changes, EditSheet, fieldsOf, isPublic, ManySheet, NewSheet, Readable, TicketSheet, type Mode } from "@/components/projekte/ticket";
import { Model, Sign, StateSign } from "@/components/projekte/zeichen";
import type { Run, Said } from "@/components/projekte/zimmer";
import { PROJECT_IDS, PROJECTS, type ProjectId } from "@/lib/projekte";
import type { Board } from "@/lib/tickets";
import { ageText, isAway, MAX_WHAT, missingFor, stateName, waitsForYou, type LogLine, type Ticket } from "@/lib/tickets-regeln";
import { answerTicket, changeTicket, reworkTicket, writeTicket } from "@/projekt-aktionen";
import { SCREEN_TONES } from "@/wohnung/projektfarben";

/**
 * Damons grosser Schirm aus der Nähe, so als sässe man selbst davor: oben die
 * Projekte, links die Tickets, in der Mitte eines davon auf Papier, daneben, was
 * sich geändert hat, rechts das Gespräch dazu. Am Telefon liegt dasselbe
 * untereinander. Was wo steht, macht allein `projekte.css`.
 */
export type Notes = { /** Was beim Testen schon abgehakt ist. */ ticks: Record<string, readonly string[]>; /** Was unten getippt, aber noch nicht gesagt ist. */ texts: Record<string, string> };
type Props = {
  phase: "blass" | "da"; /** Ist jemand mit der Tastatur da? */ keys: React.RefObject<boolean>; board: Board; active: ProjectId; ticket: Ticket | null; said: Said | null; busy: boolean; run: Run; notes: Notes; onNotes: (change: (now: Notes) => Notes) => void;
  onProject: (id: ProjectId) => void; onPick: (id: ProjectId, ticket?: string) => void; onLeave: () => void; onGone: (id: string) => Said["offer"];
};

const tone = (id: ProjectId) => ({ "--ton": SCREEN_TONES[id] }) as React.CSSProperties;
const Count = ({ of }: { of: number }) => (of > 0 ? <b className="pj-nr">{of}<span className="nur-vorlesen"> für dich</span></b> : null);

export function Screen({ phase, keys, board, active, ticket, said, busy, run, notes, onNotes, onProject, onPick, onLeave, onGone }: Props) {
  const [wanted, setMode] = useState<Mode>("ticket"), [drawer, setDrawer] = useState(false), [big, setBig] = useState(false), [code, setCode] = useState(false), [unfolded, setUnfolded] = useState(false), [side, setSide] = useState<"links" | "rechts" | null>(null);
  const root = useRef<HTMLElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const mode: Mode = ticket ? wanted : "neu", drafts = ticketsIn(board, active).filter((one) => one.state === "entwurf" && !missingFor(one));
  /** Um welches Ticket sich das Gespräch dreht. */ const shown = mode === "ticket" || mode === "aendern" ? ticket : null, changes = mode === "ticket" && ticket && !["entwurf", "wartet", "abgeschickt"].includes(ticket.state) ? ticket.changes : [];

  const calmDown = () => { setMode("ticket"); setDrawer(false); setBig(false); };
  const go = (id: ProjectId) => { if (id === active) return calmDown(); setSide(PROJECT_IDS.indexOf(id) > PROJECT_IDS.indexOf(active) ? "rechts" : "links"); calmDown(); setUnfolded(false); onProject(id); };
  const pick = (id: ProjectId, one?: string) => { if (id !== active) go(id); calmDown(); onPick(id, one); };
  const writes = () => { setDrawer(false); field.current?.focus({ preventScroll: true }); };
  const turn = (next: Mode) => { setMode(next); setDrawer(false); setBig(false); if (next === "neu") requestAnimationFrame(writes); };
  const next = (by: number) => { const at = PROJECT_IDS.indexOf(active) + by; if (PROJECT_IDS[at]) go(PROJECT_IDS[at]); };

  // --- Tasten: 1 bis 3, Pfeile, und Esc macht immer das Oberste zu ---
  const hears = useRef<(event: KeyboardEvent) => void>(null);
  useEffect(() => {
    hears.current = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const at = event.target instanceof HTMLElement ? event.target : null, typing = at?.matches("textarea, input") ?? false;
      if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); if (typing) at!.blur(); else if (drawer || big || (mode !== "ticket" && ticket)) calmDown(); else onLeave(); return; }
      if (typing) return;
      const id = PROJECT_IDS[Number(event.key) - 1], by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (id) go(id); else if (by) next(by);
      if (id || by) event.preventDefault();
      // Die Wohnung dahinter hört auf dieselben Tasten und soll jetzt stillhalten.
      if (id || by || /^(Arrow(Up|Down)|[+-])$/.test(event.key)) event.stopPropagation();
    };
  });
  useEffect(() => {
    const end = new AbortController();
    addEventListener("keydown", (event) => hears.current?.(event), { signal: end.signal, capture: true });
    return () => end.abort();
  }, []);
  // Wer mit der Tastatur da ist, steht auf der Überschrift.
  const spot = `${phase} ${active} ${shown?.id ?? ""} ${mode}`;
  useEffect(() => { if (phase === "da" && keys.current && !(document.activeElement instanceof HTMLTextAreaElement)) root.current?.querySelector<HTMLElement>("[data-titel]")?.focus({ preventScroll: true }); }, [spot, phase, keys]);

  // --- Wischen: nur mit dem Finger, und nur deutlich zur Seite ---
  const finger = useRef<{ x: number; y: number } | null>(null);
  const lifts = ({ clientX, clientY }: React.PointerEvent) => { const from = finger.current; finger.current = null; if (!from) return; const dx = clientX - from.x; if (Math.abs(dx) > 60 && Math.abs(dx) > 1.8 * Math.abs(clientY - from.y)) next(dx < 0 ? 1 : -1); };

  return (
    <section ref={root} className="pj-schirm" data-phase={phase} inert={phase !== "da"} aria-label="Damons Bildschirm">
      <div className="pj-tisch mit-ding"><Ding of="tisch" /></div>
      <div className="pj-buehne" onPointerDown={(event) => { finger.current = event.pointerType === "touch" && !(event.target as HTMLElement).closest("textarea, input, pre") ? { x: event.clientX, y: event.clientY } : null; }} onPointerUp={lifts} onPointerCancel={() => { finger.current = null; }}>
        <div className="pj-oben">
          {beside(active).map((id) => {
            const first = shownIn(board, id, undefined), sign = first && signOf(first, board.now.day);
            return <button key={id} type="button" style={tone(id)} onClick={() => go(id)}><b><Model of={id} />{PROJECTS[id].name}</b>{first && sign ? <><StateSign state={first.state} yours /><span>{stateName(first)}</span><em>{waitsIn(board, id)} für dich</em></> : <em>{first && first.state !== "drin" ? stateName(first) : "Nichts offen"}</em>}</button>;
          })}
        </div>
        <svg className="pj-bogen pj-hoch" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0Q50 13 100 0V10H0Z" /></svg>
        <div className="pj-mon">
          <div className="pj-reiter" role="tablist" aria-label="Projekte">
            {PROJECT_IDS.map((id, n) => <button key={id} type="button" role="tab" aria-selected={id === active} style={tone(id)} onClick={() => go(id)}><kbd>{n + 1}</kbd><Model of={id} /><span>{PROJECTS[id].name}</span><Count of={waitsIn(board, id)} /></button>)}
          </div>
          <div key={active} className="pj-felder" data-von={side ?? undefined} data-vergleich={changes.length > 0 || undefined}>
            <Tree board={board} active={active} shown={mode === "ticket" ? ticket : null} mode={mode} many={drafts.length > 1} open={drawer} onPick={(id) => pick(active, id)} onMode={turn} />
            {drawer && <button type="button" className="pj-dunkel" aria-label="Tickets zumachen" onClick={() => setDrawer(false)} />}
            <div className="pj-lang" key={`${shown?.id ?? "neu"} ${mode}`}>
              {mode === "neu" || !ticket ? <NewSheet project={active} empty={!ticket} onWrite={writes} />
                : mode === "mehrere" ? <ManySheet tickets={drafts} run={run} busy={busy} onMode={turn} />
                : mode === "aendern" ? <EditSheet ticket={ticket} board={board} run={run} busy={busy} onMode={turn} onPick={pick} />
                : <TicketSheet key={`${ticket.id} ${ticket.state}`} ticket={ticket} board={board} run={run} busy={busy} onMode={turn} onWrite={writes} onPick={pick} onGone={onGone}
                    ticked={notes.ticks[`${ticket.id} ${ticket.since}`] ?? []} onTicked={(lines) => onNotes((now) => ({ ...now, ticks: { ...now.ticks, [`${ticket.id} ${ticket.since}`]: lines } }))} />}
              {changes.length > 0 && <>
                <button type="button" className="pj-klappe" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}><Sign name={unfolded ? "auf" : "ab"} />Was sich geändert hat<span>{changes.length} {changes.length === 1 ? "Stelle" : "Stellen"}</span></button>
                <div className="pj-falte" data-zu={!unfolded || undefined}><Changes changes={changes} tried={ticket!.state === "gescheitert"} code={code} onCode={setCode} /></div>
              </>}
            </div>
            <Talk ref={field} board={board} active={active} ticket={shown} said={said} busy={busy} run={run} big={big} onBig={setBig} notes={notes} onNotes={onNotes} onPick={pick} />
          </div>
          <footer className="pj-status">
            {board.probe && <span><Sign name="probe" />Nur zur Probe: Nichts geht hinaus.</span>}
            {shown && <span className="pj-zuletzt">Zuletzt {ageText(shown.since, board.now) === "eben" ? "gerade eben" : `vor ${ageText(shown.since, board.now).replace("Tage", "Tagen")}`}</span>}
            <span>{PROJECTS[active].public ? "Öffentlich" : "Nicht öffentlich"}</span>
          </footer>
        </div>
        <svg className="pj-bogen pj-tief" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10Q50 -3 100 10V0H0Z" /></svg>
      </div>
      <div className="pj-tasten">
        <Key only="hand" on={drawer} onClick={() => { setDrawer(!drawer); setBig(false); }}><Sign name="liste" /><span>Tickets</span></Key>
        <Key only="hand" on={mode === "neu"} onClick={() => turn("neu")}><Sign name="neu" /><span>Neu</span></Key>
        <Key esc onClick={onLeave}><kbd>Esc</kbd><Sign name="zimmer" /><span>Zimmer</span></Key>
        {PROJECT_IDS.map((id, n) => <Key key={id} only="tisch" on={id === active} onClick={() => go(id)}><kbd>{n + 1}</kbd><span>{PROJECTS[id].name}</span></Key>)}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- ein festes kleines Bild, kein Grund für den Umweg über den Bilddienst */}
      <img className="pj-kopf" src="/wohnung/kopf.webp" alt="" draggable={false} />
    </section>
  );
}

/** Eine dicke Taste auf dem Tisch. `only`: nur am Telefon, oder nur am breiten Schirm. */
function Key({ only, on = false, esc = false, onClick, children }: { only?: "hand" | "tisch"; on?: boolean; esc?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="pj-taste mit-ding" data-nur={only} data-esc={esc || undefined} aria-pressed={only ? on : undefined} onClick={onClick}><Ding of="taste" on={on} {...(esc && { tone: "#66758a", base: "#3c4757" })} />{children}</button>;
}

function Tree({ board, active, shown, mode, many, open, onPick, onMode }: { board: Board; active: ProjectId; shown: Ticket | null; mode: Mode; many: boolean; open: boolean; onPick: (id: string) => void; onMode: (mode: Mode) => void }) {
  const { now } = board;
  return (
    <nav className="pj-baum" data-auf={open || undefined} aria-label={`Tickets zu ${PROJECTS[active].name}`}>
      <div>
        {groupsOf(board, active).map(({ name, kind, list }) => (
          <section key={kind}>
            <h4>{name}<span>{list.length}</span></h4>
            <ul>
              {list.map((ticket) => (
                <li key={ticket.id}><button type="button" className="pj-datei" aria-current={shown?.id === ticket.id || undefined} onClick={() => onPick(ticket.id)}><StateSign state={ticket.state} yours={waitsForYou(ticket, now.day)} /><span>{ticket.title}</span><em>{stateName(ticket)}, {ageText(ticket.since, now)}</em></button></li>
              ))}
            </ul>
            {kind === "du" && many && <button type="button" className="pj-leise" aria-current={mode === "mehrere" || undefined} onClick={() => onMode("mehrere")}><Sign name="stapel" />Mehrere freigeben</button>}
          </section>
        ))}
      </div>
      <button type="button" className="pj-leise pj-neu" aria-current={mode === "neu" || undefined} onClick={() => onMode("neu")}><Sign name="neu" />Neues Ticket</button>
    </nav>
  );
}

// --- Das Gespräch --------------------------------------------------------------

const clockOf = ({ at }: LogLine, today: string) => { const [day, time] = at.split(" "), [, month, date] = day.split("-").map(Number); return day === today ? time : `${date}.${month}. ${time}`; };

function Talk({ ref, board, active, ticket, said, busy, run, big, onBig, notes, onNotes, onPick }: { ref: React.RefObject<HTMLTextAreaElement | null>; big: boolean; onBig: (on: boolean) => void } & Pick<Props, "board" | "active" | "ticket" | "said" | "busy" | "run" | "notes" | "onNotes" | "onPick">) {
  const { does, hint, hinaus } = typingFor(ticket), key = does === "neu" ? `neu ${active}` : ticket!.id, text = notes.texts[key] ?? "", log = ticket?.log ?? [], last = log.at(-1);
  const set = (next: string) => onNotes((now) => ({ ...now, texts: { ...now.texts, [key]: next } }));
  // Das Neueste steht unten.
  const lines = useRef<HTMLDivElement>(null);
  useEffect(() => { const list = lines.current; if (list) list.scrollTop = list.scrollHeight; }, [ticket?.id, log.length, big, said]);
  const send = () => {
    const more = text.trim(); if (!more || busy) return;
    const after = (id?: string) => { set(""); if (does === "neu" && id) onPick(active, id); };
    if (does === "neu") return run(() => writeTicket(more, active), { after });
    const { id, project, what } = ticket!;
    run(() => (does === "antwort" ? answerTicket(id, more, isPublic(project)) : does === "nacharbeit" ? reworkTicket(id, more, isPublic(project)) : changeTicket(id, { ...fieldsOf(ticket!), what: withMore(what, more) })), { after: () => set("") });
  };
  return (
    <section className="pj-term" data-gross={big || undefined} aria-label="Gespräch zum Ticket">
      <button type="button" className="pj-griff" aria-expanded={big} onClick={() => onBig(!big)}><Sign name={big ? "ab" : "auf"} /><span>{big ? "Kleiner" : (last?.text ?? "Ich höre. Was soll anders werden?")}</span></button>
      <div ref={lines} className="pj-zeilen" tabIndex={-1}>
        {log.length === 0 && <p data-von="damon"><b>damon</b>{ticket ? "Hier steht, was zu diesem Ticket geschieht." : "Ich höre. Was soll anders werden?"}</p>}
        {log.map((one, n) => <p key={n} data-von={one.by}><time>{clockOf(one, board.now.day)}</time><b>{one.by}</b>{one.text}</p>)}
        {ticket && isAway(ticket) && <p className="pj-laeuft" aria-hidden="true"><i /></p>}
      </div>
      <div className="pj-meldung" role="status">{said && <p data-schlecht={said.bad || undefined}>{said.text}{said.offer && <button type="button" disabled={busy} onClick={said.offer.run}>{said.offer.label}</button>}</p>}</div>
      <form onSubmit={(event) => { event.preventDefault(); send(); }}>
        {hinaus && text.trim() !== "" && <Readable project={ticket!.project} what="Was du schreibst," />}
        {does === "neu" && ticket && <p className="pj-ziel">Daraus wird ein neues Ticket.</p>}
        <textarea ref={ref} rows={1} value={text} maxLength={does === "neu" ? MAX_WHAT : 1000} placeholder={hint} aria-label={hint} enterKeyHint="send" onChange={(event) => set(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }} />
        <button type="submit" disabled={busy || text.trim() === ""} aria-label="Damon sagen"><Sign name="senden" /></button>
      </form>
    </section>
  );
}
