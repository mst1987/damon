import Link from "next/link";

import { acceptIdea, acceptSuggestion, completeTask, declineIdea, declineSuggestion, moveTask, skipTask } from "@/aktionen";
import { BILDER } from "@/components/bilder";
import { Icon } from "@/components/icon";
import { DaySheet } from "@/components/kalenderblatt";
import { Speech } from "@/components/sprechblase";
import { Act } from "@/components/tun";
import { Drawing, Product } from "@/components/ware";
import { Tile } from "@/components/zeichen";
import type { Idea } from "@/lib/alltag";
import type { PlanItem } from "@/lib/plan";
import type { Line, Picture } from "@/lib/tipps";
import type { Suggestion } from "@/lib/vorschlag";
import { wareFor } from "@/lib/ware";
import { addDays, type Now } from "@/lib/zeit";

/** Was Damon von sich aus sagt und anbietet: als Sprechblase oben oder als Karten weiter unten. */

const YES = { aufgabe: "Mach ich", routine: "Als Routine", einkauf: "Auf die Liste", tipp: "Erzähl mir mehr" } as const;

const SuggestionButtons = ({ suggestion: { key, accept, action } }: { suggestion: Suggestion }) => (
  <>
    <Act action={acceptSuggestion.bind(null, key, "time" in action ? action.time : "")} className="knopf klein ja" leaves>{accept}</Act>
    <Act action={declineSuggestion.bind(null, key)} className="knopf klein leise" quiet leaves>Nein</Act>
  </>
);

const IdeaButtons = ({ idea: { id, action } }: { idea: Idea }) => (
  <>
    {action.kind === "tipp" ? (
      <Link className="knopf klein" href={`/chat?idee=${id}`}>{YES.tipp}</Link>
    ) : (
      <Act action={acceptIdea.bind(null, id)} className="knopf klein ja" leaves>{YES[action.kind]}</Act>
    )}
    <Act action={declineIdea.bind(null, id)} className="knopf klein leise" quiet leaves>Nein danke</Act>
  </>
);

const Sticker = ({ name }: { name: Picture }) => <Drawing shapes={BILDER[name]} size={64} />;

/** Etwas aus dem Haushalt erkennt man am Kalenderblatt, Eigenes an seinem Zeichen. */
const ItemSticker = ({ item, today }: { item: PlanItem; today: string }) =>
  item.source === "haushalt" ? <DaySheet day={item.day ?? today} today={today} /> : <Tile title={item.title} size={52} />;

function picture(line: Line, today: string) {
  if (line.kind === "tipp") return <Sticker name={line.picture} />;
  if (line.kind === "idee") return <Sticker name="birne" />;
  if (line.item) return <ItemSticker item={line.item} today={today} />;
  const { action } = (line as Extract<Line, { kind: "vorschlag" }>).suggestion;
  if (action.kind === "artikel") return <Product ware={wareFor(action.names[0])} size={62} />;
  return action.kind === "routine" ? <Tile title={action.title} size={52} /> : <Sticker name="tasche" />;
}

function buttons(line: Line, today: string) {
  switch (line.kind) {
    case "tipp":
      return line.link && <Link className="knopf klein" href={line.link.href}>{line.link.text}</Link>;
    case "vorschlag":
      return <SuggestionButtons suggestion={line.suggestion} />;
    case "idee":
      return <IdeaButtons idea={line.idea} />;
    case "frage": {
      const { source, id, routine } = line.item;
      const notToday = source === "damon" && routine ? skipTask.bind(null, source, id) : moveTask.bind(null, source, id, addDays(today, 1));
      return (
        <>
          <Act action={completeTask.bind(null, source, id)} className="knopf klein ja" celebrate>Erledigt</Act>
          <Act action={notToday} className="knopf klein leise" leaves>{source === "damon" && routine ? "Heute nicht" : "Auf morgen"}</Act>
        </>
      );
    }
  }
}

/** Ein Satz, Wort für Wort: So sieht man ihn beim Reden entstehen. */
const Words = ({ text }: { text: string }) =>
  text.split(" ").map((word, index) => <span key={index} style={{ "--w": index } as React.CSSProperties}>{word} </span>);

/** Oben, solange nichts ansteht: Damon sagt den Tipp für jetzt, der Rest kommt beim Blättern. */
export function Sayings({ lines, now, hello }: { lines: readonly Line[]; now: Now; hello: string | null }) {
  return (
    <Speech
      lines={lines.map((line, index) => ({
        key: line.key,
        node: (
          <>
            <header><span className="bild">{picture(line, now.day)}</span><b>{line.label}</b></header>
            <p><Words text={index === 0 && hello && line.kind === "tipp" ? `${hello} ${line.text}` : line.text} /></p>
            {line.kind === "idee" && line.idea.reason && <small>{line.idea.reason}</small>}
            <footer>{buttons(line, now.day)}</footer>
          </>
        ),
      }))}
    />
  );
}

/** Dasselbe Angebot als Karten, wenn oben gerade eine Aufgabe steht. */
export function Proposals({ suggestions, ideas }: { suggestions: readonly Suggestion[]; ideas: readonly Idea[] }) {
  if (suggestions.length + ideas.length === 0) return null;
  return (
    <section className="angebote">
      <h2>Was ich dir abnehmen kann</h2>
      <ul>
        {suggestions.map((suggestion) => (
          <li key={suggestion.key}>
            <p>{suggestion.text}</p>
            <div className="reihe"><SuggestionButtons suggestion={suggestion} /></div>
          </li>
        ))}
        {ideas.map((idea) => (
          <li key={idea.id} className="idee">
            <p>{idea.text}{idea.reason && <small><Icon name="idee" size={16} />{idea.reason}</small>}</p>
            <div className="reihe"><IdeaButtons idea={idea} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
