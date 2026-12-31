import Link from "next/link";

import { acceptIdea, acceptSuggestion, declineIdea, declineSuggestion } from "@/aktionen";
import { Icon } from "@/components/icon";
import { Act } from "@/components/tun";
import type { Idea } from "@/lib/alltag";
import type { Suggestion } from "@/lib/vorschlag";

const YES = { aufgabe: "Mach ich", routine: "Als Routine", einkauf: "Auf die Liste", tipp: "Erzähl mir mehr" } as const;

/** Was Damon von sich aus anbietet: erst die festen Regeln, dann Claudes Ideen für den Alltag. */
export function Proposals({ suggestions, ideas }: { suggestions: readonly Suggestion[]; ideas: readonly Idea[] }) {
  if (suggestions.length + ideas.length === 0) return null;
  return (
    <section className="angebote">
      <h2>Was ich dir abnehmen kann</h2>
      <ul>
        {suggestions.map(({ key, text, accept, action }) => (
          <li key={key}>
            <p>{text}</p>
            <div className="reihe">
              <Act action={acceptSuggestion.bind(null, key, "time" in action ? action.time : "")} className="knopf klein ja" leaves>{accept}</Act>
              <Act action={declineSuggestion.bind(null, key)} className="knopf klein leise" quiet leaves>Nein</Act>
            </div>
          </li>
        ))}
        {ideas.map(({ id, text, reason, action }) => (
          <li key={id} className="idee">
            <p>{text}{reason && <small><Icon name="idee" size={16} />{reason}</small>}</p>
            <div className="reihe">
              {action.kind === "tipp" ? (
                <Link className="knopf klein" href={`/chat?idee=${id}`}>{YES.tipp}</Link>
              ) : (
                <Act action={acceptIdea.bind(null, id)} className="knopf klein ja" leaves>{YES[action.kind]}</Act>
              )}
              <Act action={declineIdea.bind(null, id)} className="knopf klein leise" quiet leaves>Nichts für mich</Act>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
