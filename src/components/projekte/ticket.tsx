"use client";

import { useState } from "react";

import { headOf } from "@/components/projekte/stand";
import { Model, Sign, StateSign, type SignName } from "@/components/projekte/zeichen";
import type { Run, Said } from "@/components/projekte/zimmer";
import { PROJECT_IDS, PROJECTS, type ProjectId } from "@/lib/projekte";
import type { Board } from "@/lib/tickets";
import { canUndo, linesOf, MAX_TITLE, MAX_WHAT, missingFor, readableByAll, SIZES, waitsForYou, type Change, type Size, type Ticket, type TicketFields } from "@/lib/tickets-regeln";
import { acceptTicket, answerTicket, changeTicket, discardTicket, recallTicket, releaseTickets, restTicket, retryTicket, undoTicket } from "@/projekt-aktionen";
import { SCREEN_TONES } from "@/wohnung/projektfarben";

/** Das Ticket, wie es auf Damons Schirm liegt: auf Papier, darunter, was man damit tun kann. */

export type Mode = "ticket" | "neu" | "mehrere" | "aendern";
type Common = { board: Board; run: Run; busy: boolean; onMode: (mode: Mode) => void };

export const isPublic = (project: ProjectId | null) => project !== null && PROJECTS[project].public;
export const fieldsOf = ({ project, title, what, done, size }: Ticket): TicketFields => ({ project, title, what, done, size });

export function Button({ sign, main = false, off = false, busy = false, onClick, children }: { sign: SignName; main?: boolean; /** Geht gerade nicht, aus einem Grund, der daneben steht. */ off?: boolean; busy?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className={`pj-knopf${main ? " pj-haupt" : ""}`} disabled={off || busy} onClick={onClick}><Sign name={sign} />{children}</button>;
}

/** Steht direkt über jedem Knopf, der etwas hinausschickt. Dass gerade nur geübt wird, steht unten am Schirm. */
export function Readable({ project, what = "Dieses Ticket" }: { project: ProjectId | null; what?: string }) {
  if (!project) return null;
  return <p className="pj-liest">{PROJECTS[project].public ? <span className="pj-alle"><Sign name="welt" />Öffentlich: {what} kann danach jeder lesen.</span> : <span><Sign name="auge" />Nicht öffentlich. Lesen können es nur du und Claude.</span>}</p>;
}

function ProjectChoice({ value, onChange, busy }: { value: ProjectId | null; onChange: (project: ProjectId) => void; busy: boolean }) {
  return (
    <div className="pj-wahl" role="group" aria-label="Projekt">
      {PROJECT_IDS.map((id) => <button key={id} type="button" aria-pressed={value === id} disabled={busy} style={{ "--ton": SCREEN_TONES[id] } as React.CSSProperties} onClick={() => onChange(id)}><Model of={id} />{PROJECTS[id].name}</button>)}
    </div>
  );
}

const Head = ({ ticket, board: { now }, children }: { ticket: Ticket; board: Board; children?: React.ReactNode }) => <p className="pj-stand"><StateSign state={ticket.state} yours={waitsForYou(ticket, now.day)} /><span>{children ?? headOf(ticket, now)}</span></p>;
const Title = ({ children }: { children: React.ReactNode }) => <h3 tabIndex={-1} data-titel="">{children}</h3>;
const Sheet = ({ children, foot }: { children: React.ReactNode; foot?: React.ReactNode }) => <article className="pj-dok"><div className="pj-roll">{children}</div>{foot && <div className="pj-fuss">{foot}</div>}</article>;

const Points = ({ lines, done }: { lines: readonly string[]; done: boolean }) => <ul className="pj-punkte">{lines.map((text) => <li key={text}><span><i className={done ? "pj-voll" : ""}>{done && <Sign name="haken" />}</i>{text}</span></li>)}</ul>;

type TicketProps = Common & { ticket: Ticket; ticked: readonly string[]; onTicked: (lines: readonly string[]) => void; /** Ins Eingabefeld: antworten, oder sagen, was fehlt. */ onWrite: () => void; onPick: (id: ProjectId, ticket?: string) => void; onGone: (id: string) => Said["offer"] };

export function TicketSheet(props: TicketProps) {
  const { ticket, board, ticked, onTicked } = props, { state, title, what, done, question, reason, project } = ticket, tests = state === "testen", tested = state === "uebergabe" || state === "drin" || state === "haengt";
  if (state === "entwurf" && missingFor(ticket)) return <AskSheet {...props} />;
  return (
    <Sheet foot={<Actions {...props} />}>
      <Head ticket={ticket} board={board} />
      <Title>{title}</Title>
      {state === "frage" && <p className="pj-sagt">{question}</p>}
      {(state === "gescheitert" || state === "haengt") && reason && <p className="pj-sagt">{reason}</p>}
      <p className="pj-was">{what}</p>
      {done.length > 0 && <h4>{tests ? "Probier das aus" : tested ? "Das hast du getestet" : "Daran merkt man, dass es fertig ist"}</h4>}
      {tests ? (
        <ul className="pj-punkte">
          {done.map((text) => { const on = ticked.includes(text); return <li key={text}><button type="button" aria-pressed={on} onClick={() => onTicked(on ? ticked.filter((one) => one !== text) : [...ticked, text])}><i><Sign name="haken" /></i>{text}</button></li>; })}
        </ul>
      ) : <Points lines={done} done={tested} />}
      {!project && <p className="pj-klein">Noch ohne Projekt.</p>}
    </Sheet>
  );
}

/** Was man mit dem Ticket tun kann. */
function Actions({ ticket, run, busy, onMode, onWrite, onPick, onGone, ticked }: TicketProps) {
  const { id, state, project, done, choices, link, stoppable } = ticket, live = project !== null && PROJECTS[project].goesOnline, open = done.filter((text) => !ticked.includes(text)).length;
  const [sure, setSure] = useState(false);
  switch (state) {
    case "entwurf":
      if (sure) return <><p className="pj-frage">Wirklich löschen?</p><div className="pj-tun"><Button sign="muell" busy={busy} onClick={() => run(() => discardTicket(id), { offer: onGone(id) })}>Ja, löschen</Button><Button sign="zurueck" main onClick={() => setSure(false)}>Behalten</Button></div></>;
      return <><Readable project={project} /><div className="pj-tun"><Button sign="hoch" main busy={busy} onClick={() => run(() => releaseTickets([id], isPublic(project)))}>Freigeben</Button><Button sign="stift" busy={busy} onClick={() => onMode("aendern")}>Ändern</Button><Button sign="muell" busy={busy} onClick={() => setSure(true)}>Löschen</Button></div></>;
    case "frage":
      return <><Readable project={project} what="Deine Antwort" /><div className="pj-tun">{choices.map((choice) => <Button key={choice} sign="senden" main busy={busy} onClick={() => run(() => answerTicket(id, choice, isPublic(project)))}>{choice}</Button>)}<Button sign="stift" main={choices.length === 0} busy={busy} onClick={onWrite}>{choices.length === 0 ? "Antworten" : "Anders antworten"}</Button></div></>;
    case "testen":
      return (
        <>
          <div className="pj-tun">
            {link && <a className={`pj-knopf${open > 0 ? " pj-haupt" : ""}`} href={link} target="_blank" rel="noopener noreferrer"><Sign name="oeffnen" />Ausprobieren</a>}
            <Button sign="haken" main={open === 0} off={open > 0} busy={busy} onClick={() => run(() => acceptTicket(id, live))}>{live ? "Passt, online stellen" : "Passt, übernehmen"}</Button>
            <Button sign="stift" busy={busy} onClick={onWrite}>Etwas fehlt</Button>
          </div>
          <p className="pj-klein">{open > 0 ? `Noch ${open} ${open === 1 ? "Sache" : "Sachen"} ausprobieren und abhaken, dann kannst du zustimmen.` : `Danach hast du noch eine Minute Bedenkzeit.${live ? " Dann ist es für alle online." : " Online geht es nicht von selbst."}`}</p>
        </>
      );
    case "haengt":
      return <div className="pj-tun"><Button sign="nochmal" main busy={busy} onClick={() => run(() => acceptTicket(id, live))}>{live ? "Nochmal online stellen" : "Nochmal übernehmen"}</Button><Button sign="stift" busy={busy} onClick={onWrite}>Zurück an Claude</Button><Button sign="liegen" busy={busy} onClick={() => run(() => restTicket(id))}>Liegen lassen</Button></div>;
    case "gescheitert":
      return <><Readable project={project} /><div className="pj-tun"><Button sign="nochmal" main busy={busy} onClick={() => run(() => retryTicket(id, isPublic(project)))}>Noch einmal versuchen</Button><Button sign="stift" busy={busy} onClick={() => onMode("aendern")}>Ändern</Button><Button sign="liegen" busy={busy} onClick={() => run(() => restTicket(id))}>Liegen lassen</Button></div></>;
    default:
      if (stoppable) return <div className="pj-tun"><Button sign="halt" main busy={busy} onClick={() => run(() => recallTicket(id))}>{state === "wartet" ? "Anhalten" : "Doch nicht"}</Button></div>;
      if (canUndo(ticket)) return <><div className="pj-tun"><Button sign="zurueck" busy={busy} onClick={() => run(() => undoTicket(id), { after: (next) => next && project && onPick(project, next) })}>Rückgängig machen</Button></div><p className="pj-klein">Das wird ein neues Ticket für Claude. Du gibst es wie jedes andere frei.</p></>;
      return <p className="pj-klein">Du musst nichts tun. Hier steht, wenn Claude fertig ist oder etwas fragt.</p>;
  }
}

/** Die eine Rückfrage: woran man sieht, dass es fertig ist. Das Projekt ist schon gewählt, wenn er es erkannt hat. */
function AskSheet({ ticket, board, run, busy, onPick, onGone }: TicketProps) {
  const [project, setProject] = useState(ticket.project), [done, setDone] = useState(ticket.done.join("\n")), ready = project !== null && linesOf(done).length > 0;
  return (
    <Sheet foot={<><div className="pj-tun">
      <Button sign="stift" main={ready} off={!ready} busy={busy} onClick={() => run(() => changeTicket(ticket.id, { ...fieldsOf(ticket), project, done: linesOf(done) }), { after: () => project && onPick(project, ticket.id) })}>Aufschreiben</Button>
      <Button sign="muell" busy={busy} onClick={() => run(() => discardTicket(ticket.id), { offer: onGone(ticket.id) })}>Doch nicht</Button>
    </div>{!ready && <p className="pj-klein">{project ? "Ein Punkt reicht. Danach liest du es noch einmal und gibst es frei." : "Wähl noch das Projekt."}</p>}</>}>
      <Head ticket={ticket} board={board} />
      <Title>{ticket.title}</Title>
      <p className="pj-was">{ticket.what}</p>
      {!ticket.project && <><h4>Für welches Projekt ist das?</h4><ProjectChoice value={project} onChange={setProject} busy={busy} /></>}
      <label className="pj-feld"><h4>Woran sehen wir, dass es fertig ist?</h4><textarea rows={3} value={done} onChange={(event) => setDone(event.target.value)} placeholder="Eine Zeile je Punkt" /></label>
    </Sheet>
  );
}

export function EditSheet({ ticket, board, run, busy, onMode, onPick }: Common & { ticket: Ticket; onPick: (id: ProjectId, ticket?: string) => void }) {
  const [project, setProject] = useState(ticket.project), [title, setTitle] = useState(ticket.title), [what, setWhat] = useState(ticket.what), [done, setDone] = useState(ticket.done.join("\n")), [size, setSize] = useState<Size>(ticket.size);
  const save = () => run(() => changeTicket(ticket.id, { project, title, what, done: linesOf(done), size }), { after: () => { onMode("ticket"); if (project) onPick(project, ticket.id); } });
  return (
    <Sheet foot={<div className="pj-tun"><Button sign="haken" main busy={busy} onClick={save}>Speichern</Button><Button sign="zurueck" onClick={() => onMode("ticket")}>Zurück</Button></div>}>
      <Head ticket={ticket} board={board}>Ticket ändern</Head>
      <label className="pj-feld"><h4>Titel</h4><input value={title} maxLength={MAX_TITLE} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="pj-feld"><h4>Was</h4><textarea rows={4} value={what} maxLength={MAX_WHAT} onChange={(event) => setWhat(event.target.value)} /></label>
      <label className="pj-feld"><h4>Daran merkt man, dass es fertig ist</h4><textarea rows={4} value={done} onChange={(event) => setDone(event.target.value)} placeholder="Eine Zeile je Punkt" /></label>
      <h4>Größe</h4>
      <div className="pj-wahl" role="group" aria-label="Größe">{SIZES.map((one) => <button key={one} type="button" aria-pressed={size === one} onClick={() => setSize(one)}>{one}</button>)}</div>
      <h4>Projekt</h4>
      <ProjectChoice value={project} onChange={setProject} busy={busy} />
    </Sheet>
  );
}

/** Mehrere Entwürfe auf einmal freigeben. Testen und zustimmen geht danach nur einzeln. */
export function ManySheet({ tickets, run, busy, onMode }: Omit<Common, "board"> & { tickets: readonly Ticket[] }) {
  const [left, setLeft] = useState<readonly string[]>([]), chosen = tickets.filter(({ id }) => !left.includes(id)), open = readableByAll(chosen), count = chosen.length;
  return (
    <Sheet foot={<><Readable project={chosen[0]?.project ?? null} what={count === 1 ? "Das" : "Das alles"} /><div className="pj-tun"><Button sign="hoch" main off={count === 0} busy={busy} onClick={() => run(() => releaseTickets(chosen.map(({ id }) => id), open > 0), { says: true, after: () => onMode("ticket") })}>{count === 1 ? "1 Ticket freigeben" : `${count} Tickets freigeben`}</Button><Button sign="zurueck" onClick={() => onMode("ticket")}>Doch einzeln</Button></div><p className="pj-klein">Testen und zustimmen machst du danach bei jedem einzeln.</p></>}>
      <p className="pj-stand"><StateSign state="entwurf" yours /><span>Mehrere freigeben</span></p>
      <Title>Was soll Claude zusammen bekommen?</Title>
      <ul className="pj-punkte">{tickets.map(({ id, title }) => { const on = !left.includes(id); return <li key={id}><button type="button" aria-pressed={on} onClick={() => setLeft(on ? [...left, id] : left.filter((one) => one !== id))}><i><Sign name="haken" /></i>{title}</button></li>; })}</ul>
    </Sheet>
  );
}

export function NewSheet({ project, empty, onWrite }: { project: ProjectId; /** Liegt hier gerade gar nichts? */ empty: boolean; onWrite: () => void }) {
  return (
    <Sheet foot={<div className="pj-tun"><Button sign="stift" main onClick={onWrite}>Aufschreiben</Button></div>}>
      <p className="pj-stand"><StateSign state={empty ? "drin" : "entwurf"} yours={!empty} /><span>{empty ? "Hier ist nichts offen" : "Neues Ticket"}</span></p>
      <Title>Was soll bei {PROJECTS[project].name} anders werden?</Title>
      <p className="pj-was">Schreib es einfach so hin, wie du es sagen würdest. Ich mache ein Ticket daraus und zeige es dir. Claude bekommt es erst, wenn du es freigibst.</p>
    </Sheet>
  );
}

/** Was sich geändert hat, in Worten und, wenn Claude es mitschickt, im Code. */
export function Changes({ changes, tried, code, onCode }: { changes: readonly Change[]; /** Der Versuch ging nicht: Im Projekt ist davon nichts. */ tried: boolean; code: boolean; onCode: (on: boolean) => void }) {
  const hasCode = changes.some((one) => one.code.length > 0), shows = code && hasCode;
  return (
    <section className="pj-vgl" aria-label="Was sich geändert hat">
      <header><h4>Was sich geändert hat</h4>{hasCode && <div className="pj-schalter" role="group" aria-label="Ansicht"><button type="button" aria-pressed={!shows} onClick={() => onCode(false)}>In Worten</button><button type="button" aria-pressed={shows} onClick={() => onCode(true)}>Im Code</button></div>}</header>
      {tried && <p className="pj-klein">Das war der Versuch. Er ist nicht im Projekt.</p>}
      {changes.map(({ place, before, after, code: lines }, n) => (
        <div key={n} className="pj-stelle">
          <h5>{place}</h5>
          {shows && lines.length > 0
            ? <pre>{lines.map(({ sign, text }, k) => <span key={k} className={sign === "-" ? "pj-alt" : "pj-jetzt"}><b>{sign === "-" ? "−" : "+"}</b>{text}</span>)}</pre>
            : <>{before.map((text, k) => <p key={k} className="pj-alt"><b>{k === 0 && "Vorher"}</b><span>{text}</span></p>)}{after.map((text, k) => <p key={k} className="pj-jetzt"><b>{k === 0 && "Jetzt"}</b><span>{text}</span></p>)}</>}
        </div>
      ))}
    </section>
  );
}
