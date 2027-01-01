import Link from "next/link";

import { closeDay, completeTask, laterTask } from "@/aktionen";
import { LinkedTask, NewTask } from "@/components/aufgabenblatt";
import { Stage } from "@/components/buehne";
import { Icon } from "@/components/icon";
import { Wordmark } from "@/components/logo";
import { PushHint } from "@/components/push-schalter";
import { MiniShelf } from "@/components/regal";
import { DaySheet } from "@/components/kalenderblatt";
import { DayList, DoneList, HomeList, LaterList } from "@/components/tagesliste";
import { Act } from "@/components/tun";
import { Proposals, Sayings } from "@/components/vorschlaege";
import { requireLogin } from "@/lib/auth";
import { greetingFor, phaseOf, pinsFor } from "@/lib/buehne";
import { loadToday } from "@/lib/heute";
import { dayLine, dueNow, moodFor, type PlanItem } from "@/lib/plan";
import { pushKey } from "@/lib/push";
import { salute } from "@/lib/tipps";
import { addDays, formatDay, type Now } from "@/lib/zeit";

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
  const [fromHome, own] = [open.filter(({ source }) => source === "haushalt"), open.filter(({ source }) => source === "damon")];
  const wanted = aufgabe ? [...open, ...upcoming, ...ahead].find(({ id }) => id === aufgabe) : undefined;
  const publicKey = pushKey();
  const tomorrowMeal = home?.meals.find(({ day }) => day === addDays(now.day, 1));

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
              {due.source === "haushalt" && <DaySheet day={due.day ?? now.day} today={now.day} size="gross" />}
              <div>
                <p className="lage">{reason(due, now)}</p>
                <h1>{due.title}</h1>
              </div>
            </div>
            <div className="reihe">
              <Act key={due.id} action={completeTask.bind(null, due.source, due.id)} className="knopf haupt" celebrate>Erledigt</Act>
              <Act key={`${due.id}-spaeter`} action={laterTask.bind(null, due.source, due.id, 30)} className="knopf glas">30 Min. später</Act>
              <Link href={`/chat?hilfe=${encodeURIComponent(`${due.source}:${due.id}`)}`} className="knopf glas nur-zeichen" aria-label="Hilf mir dabei"><Icon name="hilfe" /></Link>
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
          {fromHome.length > 0 && <HomeList open={fromHome} now={now} />}
          <section>
            <h2>Dein Plan</h2>
            {own.length > 0 && <DayList open={own} now={now} />}
            <NewTask className="dazu-zeile"><span><Icon name="plus" size={22} /></span>Etwas eintragen</NewTask>
          </section>
          <DoneList items={done} />
        </div>

        <div className="daneben">
          {due && <Proposals suggestions={suggestions} ideas={ideas} />}
          {home && <MiniShelf articles={home.shopping} cart={home.cart.length} />}
          {home && (home.meal || tomorrowMeal) && (
            <p className="gericht">
              <Icon name="essen" size={26} />
              <span>
                {home.meal ? `Heute gibt es ${home.meal}` : "Heute ist nichts geplant"}
                {tomorrowMeal && <small>Morgen {tomorrowMeal.title}</small>}
              </span>
            </p>
          )}
          {household.status === "fehler" && (
            <p className="stoerung"><Icon name="achtung" size={20} />Die Haushaltsaufgaben fehlen gerade. {household.reason}</p>
          )}
          {upcoming.length + ahead.length > 0 && (
            <section>
              <h2>Demnächst</h2>
              <LaterList items={[...upcoming, ...ahead]} now={now} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
