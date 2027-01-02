import type { Metadata } from "next";
import Link from "next/link";

import { closeDay, completeTask, laterTask } from "@/aktionen";
import { LinkedTask, NewTask } from "@/components/aufgabenblatt";
import { Stage } from "@/components/buehne";
import { Icon } from "@/components/icon";
import { Wordmark } from "@/components/logo";
import { PushHint } from "@/components/push-schalter";
import { AtHome } from "@/components/einkauf";
import { Agenda, LaterList } from "@/components/tagesliste";
import { Act } from "@/components/tun";
import { Proposals, Sayings } from "@/components/vorschlaege";
import { Tile } from "@/components/zeichen";
import { requireLogin } from "@/lib/auth";
import { isWork } from "@/lib/bereich";
import { greetingFor, phaseOf, pinsFor } from "@/lib/buehne";
import { loadToday } from "@/lib/heute";
import { dayLine, dueNow, moodFor, sortPlan, type PlanItem } from "@/lib/plan";
import { pushKey } from "@/lib/push";
import { salute } from "@/lib/tipps";
import { addDays, formatDay, type Now } from "@/lib/zeit";

export const metadata: Metadata = { title: "Heute" };
export const dynamic = "force-dynamic";

/** Warum gerade diese Aufgabe oben steht. Ohne Uhrzeit kommt keine hierher. */
const reason = ({ source, time }: PlanItem, now: Now) =>
  `${source === "haushalt" ? "Haushalt, " : ""}${time! > now.time ? `gleich um ${time}` : `jetzt dran, seit ${time}`}`.replace(/^./, (letter) => letter.toUpperCase());

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ aufgabe?: string }> }) {
  await requireLogin();
  const { aufgabe } = await searchParams;
  const { now, household, open, done, closed, upcoming, ahead, suggestions, ideas, lines } = await loadToday();
  const due = closed ? null : dueNow(open, now);
  const mood = moodFor({ due: due !== null, openCount: open.length, doneCount: done.length, closed });
  const home = household.status === "da" ? household.data : null;
  const later = sortPlan([...upcoming, ...ahead], now.day);
  const wanted = aufgabe ? [...open, ...later].find(({ id }) => id === aufgabe) : undefined;
  const publicKey = pushKey();

  return (
    <div className="heute">
      {wanted && <LinkedTask item={wanted} />}
      <Stage
        mood={mood}
        phase={closed ? "nacht" : phaseOf(now.time)}
        now={now}
        pins={pinsFor(open, done, now.day)}
        greeting={due ? greetingFor(now, open.length) : undefined}
        speech={!due && !closed && <Sayings lines={lines} now={now} hello={salute(now)} />}
      >
        <div className="kopfzeile">
          <Wordmark />
          <Link href="/abend" className="glas rund" aria-label="Tag abschließen"><Icon name="abend" /></Link>
          <NewTask className="glas rund"><Icon name="plus" size={26} /></NewTask>
        </div>
        {due ? (
          <>
            <div className="dran" key={due.id}>
              <Tile title={due.title} size={66} />
              <div>
                <p className="lage">{reason(due, now)}</p>
                <h1>{due.title}</h1>
              </div>
            </div>
            <div className="reihe">
              <Act key={due.id} action={completeTask.bind(null, due.source, due.id)} className="knopf haupt" celebrate>Erledigt</Act>
              <Act key={`${due.id}-spaeter`} action={laterTask.bind(null, due.source, due.id, 30)} className="knopf glas">30 Min. später</Act>
              {!isWork(due) && <Link href={`/chat?hilfe=${encodeURIComponent(`${due.source}:${due.id}`)}`} className="knopf glas nur-zeichen" aria-label="Hilf mir dabei"><Icon name="hilfe" /></Link>}
            </div>
          </>
        ) : closed ? (
          <>
            <p className="lage">{formatDay(now.day)}</p>
            <h1>Feierabend</h1>
            <div className="reihe"><Act action={closeDay.bind(null, false)} className="knopf glas">Tag wieder öffnen</Act></div>
          </>
        ) : (
          <h1 className="nur-vorlesen">{formatDay(now.day)}</h1>
        )}
      </Stage>

      <div className="spalten">
        <div className="tagwerk">
          {publicKey && <PushHint publicKey={publicKey} />}
          <header className="titelzeile">
            <h2>{formatDay(now.day)}</h2>
            <p>{dayLine(open, done.length, now)}</p>
          </header>
          <Agenda open={open} done={done} now={now} />
        </div>

        <div className="daneben">
          {due && <Proposals suggestions={suggestions} ideas={ideas} />}
          {home && (
            <AtHome shopping={home.shopping} cart={home.cart.length} meals={{ today: home.meal, tomorrow: home.meals.find(({ day }) => day === addDays(now.day, 1))?.title }} />
          )}
          {household.status === "fehler" && (
            <p className="stoerung"><Icon name="achtung" size={20} />Die Haushaltsaufgaben fehlen gerade. {household.reason}</p>
          )}
          {later.length > 0 && <section><h2>Demnächst</h2><LaterList items={later} now={now} /></section>}
        </div>
      </div>
    </div>
  );
}
