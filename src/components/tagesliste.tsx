import { completeTask, reopenTask } from "@/aktionen";
import { NewTask, OpenTask } from "@/components/aufgabenblatt";
import { Icon } from "@/components/icon";
import { DaySheet } from "@/components/kalenderblatt";
import { Act } from "@/components/tun";
import { Tile } from "@/components/zeichen";
import { byDay, isLate, type PlanItem } from "@/lib/plan";
import { ageOf, daysAgo, sinceDay, type Now } from "@/lib/zeit";

/**
 * Der Tag als Kalender. Zwei Zeichen tragen alles: Das Bild sagt, was es ist,
 * das Blatt links davon, von wann. Was im Haushalt offen ist, steht dazwischen
 * und trägt ein kleines Haus.
 */

const keyOf = (item: PlanItem) => `${item.source}-${item.id}`;

/** Der runde Haken, in jeder Zeile rechts: eine Münze, die sich beim Antippen sofort umdreht. */
export const Check = () => (
  <span className="muenze" aria-hidden="true"><i /><i><svg width="18" height="18" viewBox="0 0 18 18"><path d="M3.6 9.6l3.7 3.8L14.6 5" /></svg></i></span>
);

/** Ein Tag: links sein Blatt, rechts auf einer Karte, was dran ist. */
function Day({ day, now, note, children }: { day: string | null; now: Now; note?: string; children: React.ReactNode }) {
  return (
    <section className="kalendertag" data-alter={day ? ageOf(day, now.day) : "kommt"}>
      <header><DaySheet day={day} today={now.day} />{note && <small>{note}</small>}</header>
      <ul>{children}</ul>
    </section>
  );
}

/** Der Name und darunter, was man dazu wissen muss: die Uhrzeit und woher es kommt. */
const Name = ({ item }: { item: PlanItem }) => (
  <span className="titel">
    {item.title}
    {(item.time || item.source === "haushalt" || item.routine) && (
      <small>
        {item.time && <time>{item.time}</time>}
        {item.source === "haushalt" ? <><Icon name="haus" size={16} />Haushalt</> : item.routine && "Routine"}
      </small>
    )}
  </span>
);

const Row = ({ item, now }: { item: PlanItem; now: Now }) => (
  <li className={isLate(item, now) ? "zeile spaet" : "zeile"}>
    <OpenTask item={item}><Tile title={item.title} /><Name item={item} /></OpenTask>
    <Act action={completeTask.bind(null, item.source, item.id)} className="abhaken" label={`${item.title} abhaken`} celebrate><Check /></Act>
  </li>
);

/** Erst was liegen blieb, der älteste Tag oben. Dann heute, nach Uhrzeit, mit einem Strich bei „jetzt“. */
export function Agenda({ open, done, now }: { open: readonly PlanItem[]; done: readonly PlanItem[]; now: Now }) {
  const waiting = open.filter(({ day }) => day !== null && day < now.day);
  const today = open.filter((item) => !waiting.includes(item));
  const rows = today.map((item) => <Row key={keyOf(item)} item={item} now={now} />);
  // Ohne Uhrzeiten hat „jetzt“ keinen Platz.
  if (today.some(({ time }) => time !== null)) {
    const next = today.findIndex(({ time }) => time === null || time > now.time);
    rows.splice(next < 0 ? rows.length : next, 0, <li key="jetzt" className="jetzt" aria-hidden="true">{now.time}</li>);
  }
  return (
    <div className="agenda">
      {byDay(waiting).map(([day, items]) => (
        <Day key={day} day={day} now={now} note={sinceDay(day!, now.day)}>
          {items.map((item) => <Row key={keyOf(item)} item={item} now={now} />)}
        </Day>
      ))}
      <Day day={now.day} now={now} note="heute">
        {rows}
        <li><NewTask className="dazu-zeile"><span><Icon name="plus" size={22} /></span>Etwas eintragen</NewTask></li>
        {done.length > 0 && <li><DoneList items={done} /></li>}
      </Day>
    </div>
  );
}

/** Was später kommt. Aus dem Haushalt nur zum Ansehen. */
export function LaterList({ items, now }: { items: readonly PlanItem[]; now: Now }) {
  return (
    <div className="agenda spaeter">
      {byDay(items).map(([day, entries]) => (
        <Day key={day ?? "irgendwann"} day={day} now={now} note={day === null ? "irgend­wann" : daysAgo(day, now.day) === -1 ? "morgen" : undefined}>
          {entries.map((item) => {
            const content = <><Tile title={item.title} size={36} /><Name item={item} /></>;
            return <li key={keyOf(item)}>{item.source === "damon" ? <OpenTask item={item}>{content}</OpenTask> : <span className="eintrag">{content}</span>}</li>;
          })}
        </Day>
      ))}
    </div>
  );
}

function DoneList({ items }: { items: readonly PlanItem[] }) {
  return (
    <details className="geschafft">
      <summary>
        <span><Icon name="haken" /></span>
        {items.length === 1 ? "Eine Sache geschafft" : `${items.length} Dinge geschafft`}
        <Icon name="weiter" size={18} />
      </summary>
      <ul>
        {items.map((item) => (
          <li key={keyOf(item)}>
            <span>{item.title}</span>
            <Act action={reopenTask.bind(null, item.source, item.id)} className="textknopf" label={`${item.title} wieder öffnen`}>Wieder öffnen</Act>
          </li>
        ))}
      </ul>
    </details>
  );
}
