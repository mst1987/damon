import { completeTask, reopenTask } from "@/aktionen";
import { OpenTask } from "@/components/aufgabenblatt";
import { Icon } from "@/components/icon";
import { DaySheet } from "@/components/kalenderblatt";
import { Logo } from "@/components/logo";
import { Act } from "@/components/tun";
import { Tile } from "@/components/zeichen";
import { isLate, type PlanItem } from "@/lib/plan";
import { relativeDay, sinceDay, type Now } from "@/lib/zeit";

const keyOf = (item: PlanItem) => `${item.source}-${item.id}`;

/** Der runde Haken, in jeder Zeile rechts. Er füllt sich beim Antippen sofort. */
export function Check() {
  return (
    <svg className="kreis" aria-hidden="true" width="34" height="34" viewBox="0 0 34 34">
      <circle cx="17" cy="17" r="14.5" />
      <path d="M10.6 17.6l4.4 4.5L23.6 12.6" />
    </svg>
  );
}

/** Vorn das Blatt mit dem Tag (Haushalt) oder das Zeichen (Eigenes), hinten der Haken. */
function Row({ item, now }: { item: PlanItem; now: Now }) {
  const home = item.source === "haushalt";
  const before = item.day !== null && item.day < now.day;
  const note = before ? `Liegt ${sinceDay(item.day!, now.day)}` : home ? "Heute dran" : item.routine ? "Routine" : null;
  return (
    <li className={isLate(item, now) ? "zeile spaet" : "zeile"}>
      <OpenTask item={item}>
        {home ? <DaySheet day={item.day ?? now.day} today={now.day} /> : <Tile title={item.title} size={42} />}
        <span className="titel">{item.title}{note && <small>{note}</small>}</span>
        {item.time && <time>{item.time}</time>}
      </OpenTask>
      <Act action={completeTask.bind(null, item.source, item.id)} className="abhaken" label={`${item.title} abhaken`} celebrate>
        <Check />
      </Act>
    </li>
  );
}

/** Was im Haushalt offen ist: unter einem Dach, das Älteste oben. */
export function HomeList({ open, now }: { open: readonly PlanItem[]; now: Now }) {
  const waiting = open.filter(({ day }) => day !== null && day < now.day).length;
  return (
    <section className="haus">
      <svg className="schornstein" aria-hidden="true" width="46" height="58" viewBox="0 0 46 58">
        <g className="rauch"><circle cx="17" cy="14" r="5.5" /><circle cx="26" cy="7" r="4" /><circle cx="33" cy="2" r="2.6" /></g>
        <path className="stein" d="M8 26H28V58H8Z" /><path className="rand" d="M5 22H31V29H5Z" />
      </svg>
      <svg className="dach" aria-hidden="true" viewBox="0 0 400 46" preserveAspectRatio="none">
        <path className="ziegel" d="M34 2H366L398 44H2Z" />
        <path className="seite" d="M300 2H366L398 44H316Z" />
        <path className="fugen" d="M23.5 16H376.5M13 30H387M70 2V16M118 2V16M166 2V16M214 2V16M262 2V16M310 2V16M46 16V30M94 16V30M142 16V30M190 16V30M238 16V30M286 16V30M334 16V30M70 30V44M118 30V44M166 30V44M214 30V44M262 30V44M310 30V44M358 30V44" />
        <path className="kante" d="M34 2H366L398 44H2Z" />
      </svg>
      <div className="wand">
        <header>
          <h2>Haushalt</h2>
          <p>{waiting === 0 ? "Alles von heute" : waiting === 1 ? "Eins liegt schon länger" : `${waiting} liegen schon länger`}</p>
        </header>
        <ul>{open.map((item) => <Row key={keyOf(item)} item={item} now={now} />)}</ul>
      </div>
    </section>
  );
}

/**
 * Der eigene Tag als Linie: Liegengebliebenes, dann nach Uhrzeit, dazwischen der
 * kleine Damon bei „jetzt“, am Ende was keine Uhrzeit hat.
 */
export function DayList({ open, now }: { open: readonly PlanItem[]; now: Now }) {
  // Vor dem ersten Eintrag, der heute noch kommt. Ohne Uhrzeiten hat „jetzt“ keinen Platz.
  const timed = open.some((item) => item.day === now.day && item.time !== null);
  const found = open.findIndex((item) => item.day === now.day && (item.time === null || item.time > now.time));
  const at = found < 0 ? open.length : found;
  const marker = <li key="jetzt" className="jetzt" aria-hidden="true"><Logo size={28} /><span>{now.time}</span><i /></li>;
  const rows = open.map((item) => <Row key={keyOf(item)} item={item} now={now} />);
  return <ol className="strang">{timed ? [...rows.slice(0, at), marker, ...rows.slice(at)] : rows}</ol>;
}

/** Was später kommt, nach Tagen. Aus dem Haushalt nur zum Ansehen. */
export function LaterList({ items, now }: { items: readonly PlanItem[]; now: Now }) {
  const days = [...new Set(items.map(({ day }) => day))].sort((a, b) => (a ?? "9").localeCompare(b ?? "9"));
  return days.map((day) => (
    <div key={day ?? "irgendwann"} className="spaeter">
      {day ? <DaySheet day={day} today={now.day} size="klein" /> : <span className="kalender klein kommt"><span className="vorn"><b>Mal</b>?</span></span>}
      <ul className="kompakt" aria-label={day ? relativeDay(day, now.day) : "Irgendwann"}>
        {items.filter((item) => item.day === day).map((item) => {
          const content = (
            <>
              <span className="titel">{item.title}</span>
              {item.source === "haushalt" && <Icon name="haus" size={18} />}
              {item.time && <time>{item.time}</time>}
            </>
          );
          return (
            <li key={keyOf(item)}>
              {item.source === "damon" ? <OpenTask item={item}>{content}</OpenTask> : <span className="eintrag">{content}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  ));
}

export function DoneList({ items }: { items: readonly PlanItem[] }) {
  if (items.length === 0) return null;
  return (
    <details className="geschafft">
      <summary>
        <Check />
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
