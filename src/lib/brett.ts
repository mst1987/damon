import type { Today } from "@/lib/heute";
import { dueNow, firstFixed, type PlanItem } from "@/lib/plan";
import { relativeDay } from "@/lib/zeit";

/**
 * Damon im Widget-Board von Windows. Gezeichnet wird dort eine Adaptive Card
 * (`public/widgets/heute.json`), hier entsteht, was sie füllt. Oben gilt dieselbe
 * Regel wie auf der Bühne: eine Aufgabe nur, wenn sie ansteht, sonst ein Tipp.
 *
 * Ein Knopf trägt seinen Auftrag im Namen: `erledigt:<quelle>:<id>`,
 * `spaeter:<quelle>:<id>` oder `auf:<weg>`. Ausgeführt wird er in `public/sw.js`.
 */

/** So viele Zeilen passen in die mittlere Größe; die Knöpfe brauchen den Platz von einer. */
const ROWS = 3;

type State = Pick<Today, "now" | "closed" | "open" | "done" | "household" | "lines">;

const order = (what: "erledigt" | "spaeter", { source, id }: PlanItem) => `${what}:${source}:${id}`;

export function boardCard({ now, closed, open, done, household, lines }: State) {
  const due = closed ? null : dueNow(open, now);
  const tip = lines[0];
  const rest = closed ? [] : open.filter((item) => item !== due);
  const rows = due ? ROWS - 1 : ROWS;
  const next = firstFixed(rest, now);
  const shopping = household.status === "da" ? household.data.shopping.length : 0;

  let head = { kopf: "Heute", titel: done.length > 0 ? "Alles geschafft" : "Heute steht nichts an", text: "" };
  if (closed) head = { kopf: "Feierabend", titel: "Bis morgen", text: "Ich melde mich heute nicht mehr." };
  else if (due) head = { kopf: `Jetzt, ${due.time}`, titel: due.title, text: next ? `Danach um ${next.time}: ${next.title}` : "" };
  else if (tip) head = { kopf: tip.label, titel: tip.text, text: "" };

  return {
    ...head,
    knoepfe: due !== null,
    erledigt: due ? order("erledigt", due) : "",
    spaeter: due ? order("spaeter", due) : "",
    offen: rest.slice(0, rows).map((item) => ({
      titel: item.title,
      wann: item.day !== null && item.day < now.day ? relativeDay(item.day, now.day) : (item.time ?? "Heute"),
      erledigt: order("erledigt", item),
      auf: `auf:/?aufgabe=${encodeURIComponent(item.id)}`,
    })),
    mehr: rest.length > rows ? `und ${rest.length - rows} weitere` : "",
    einkauf: shopping > 0 ? `${shopping} auf der Einkaufsliste` : "",
    stand: `Stand ${now.time}`,
  };
}
