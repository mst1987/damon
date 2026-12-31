import Link from "next/link";

import { closeDay, completeTask, laterTask } from "@/aktionen";
import { NewTask } from "@/components/aufgabenblatt";
import { Stage } from "@/components/buehne";
import { Icon } from "@/components/icon";
import { Wordmark } from "@/components/logo";
import { PushHint } from "@/components/push-schalter";
import { MiniShelf } from "@/components/regal";
import { DaySheet } from "@/components/kalenderblatt";
import { DayList, DoneList, HomeList, LaterList } from "@/components/tagesliste";
import { Act } from "@/components/tun";
import { Proposals } from "@/components/vorschlaege";
import { requireLogin } from "@/lib/auth";
import { greetingFor, phaseOf, pinsFor } from "@/lib/buehne";
import { loadToday } from "@/lib/heute";
import { dayLine, moodFor, pickNext, type PlanItem } from "@/lib/plan";
import { pushKey } from "@/lib/push";
import { addDays, formatDay, sinceDay, type Now } from "@/lib/zeit";

export const dynamic = "force-dynamic";

/** Warum gerade diese Aufgabe oben steht. */
function reason({ item, waiting }: { item: PlanItem; waiting: boolean }, now: Now): string {
  if (waiting) return `Als Nächstes, um ${item.time}`;
  if (item.day && item.day < now.day) return `${item.source === "haushalt" ? "Haushalt, liegt" : "Liegt"} ${sinceDay(item.day, now.day)}`;
  return item.time ? `Jetzt dran, seit ${item.time}` : item.source === "haushalt" ? "Haushalt, heute dran" : "Jetzt dran";
}

export default async function TodayPage() {
  await requireLogin();
  const { now, household, open, done, closed, upcoming, ahead, suggestions, ideas } = await loadToday();
  const next = closed ? null : pickNext(open, now);
  const mood = moodFor({ open, doneCount: done.length, closed, now });
  const home = household.status === "da" ? household.data : null;
  const [fromHome, own] = [open.filter(({ source }) => source === "haushalt"), open.filter(({ source }) => source === "damon")];
  const publicKey = pushKey();
  const tomorrowMeal = home?.meals.find(({ day }) => day === addDays(now.day, 1));

  return (
    <div className="heute">
      <Stage mood={mood} phase={closed ? "nacht" : phaseOf(now.time)} now={now} pins={pinsFor(open, done, now.day)} greeting={greetingFor(now, open.length)}>
        <div className="kopfzeile">
          <Wordmark />
          <Link href="/abend" className="glas rund" aria-label="Tag abschließen"><Icon name="abend" /></Link>
          <NewTask className="glas rund"><Icon name="plus" size={26} /></NewTask>
        </div>
        {next ? (
          <>
            <div className="dran" key={next.item.id}>
              {next.item.source === "haushalt" && <DaySheet day={next.item.day ?? now.day} today={now.day} size="gross" />}
              <div>
                <p className="lage">{reason(next, now)}</p>
                <h1>{next.item.title}</h1>
              </div>
            </div>
            <div className="reihe" key={next.item.id}>
              <Act action={completeTask.bind(null, next.item.source, next.item.id)} className="knopf haupt" celebrate>Erledigt</Act>
              <Act action={laterTask.bind(null, next.item.source, next.item.id, 15)} className="knopf glas">15 Min. später</Act>
              <Link href={`/chat?hilfe=${encodeURIComponent(`${next.item.source}:${next.item.id}`)}`} className="knopf glas nur-zeichen" aria-label="Hilf mir dabei"><Icon name="hilfe" /></Link>
            </div>
          </>
        ) : closed ? (
          <>
            <p className="lage">{formatDay(now.day)}</p>
            <h1>Feierabend</h1>
            <div className="reihe"><Act action={closeDay.bind(null, false)} className="knopf glas">Tag wieder öffnen</Act></div>
          </>
        ) : (
          <>
            <p className="lage">{formatDay(now.day)}</p>
            <h1>{done.length > 0 ? "Alles geschafft" : "Was hast du heute vor?"}</h1>
            <div className="reihe">
              {done.length > 0 ? (
                <Link className="knopf glas" href="/abend">Tag abschließen</Link>
              ) : (
                <Link className="knopf glas" href="/chat">Mit Damon planen</Link>
              )}
            </div>
          </>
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
          <Proposals suggestions={suggestions} ideas={ideas} />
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
