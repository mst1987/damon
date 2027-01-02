"use client";

import { useEffect, useRef } from "react";

import { freshWork, runWork } from "@/arbeit-aktionen";
import { useTalk } from "@/components/arbeit/gespraech";
import { useWork } from "@/components/arbeit/stand";
import { WorkTable } from "@/components/arbeit/tisch";
import { listenSwipes } from "@/components/zettel/wischen";
import { atWork, headOf, rowsOf } from "@/lib/arbeit-blick";
import type { WorkBook } from "@/lib/arbeit-daten";
import { dayOf } from "@/lib/arbeit-schritte";
import { workWish } from "@/lib/arbeit-verstehen";
import type { DayDesk, DayView } from "@/wohnung/arbeitstisch";

const LINE = { send: runWork, fresh: freshWork };

/** Der Arbeitstag in der Wohnung: Hier läuft der Plan, und die Zeichnung erfährt daraus, was an der Wand hängt, was Damon tut und was er sagt. */
export function DayRoom({ desk, view, given }: { desk: DayDesk; view: DayView; given: WorkBook }) {
  const work = useWork(given, LINE), talk = useTalk(work), { book } = work, { scene, say, run, ask } = talk, { size: { width, wide }, tasks, taps, asked, here } = view, place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const day = dayOf(book);
    desk.lay({
      head: headOf(book), rows: day?.kind.works ? rowsOf(day, book.now.time) : [], set: scene !== null, works: atWork(day), doing: scene?.doing ?? "weg",
      say, asks: scene !== null && (scene.replies.length > 0 || scene.field !== undefined),
      hear(text) { const wish = workWish(text, book.now); if (wish) run(wish); return wish !== null; },
    });
  }, [desk, book, scene, say, run]);

  // Tippt man ihn an, geht es um den Block, der gerade läuft.
  const tapped = useRef(taps), opens = scene?.card?.opens === true;
  useEffect(() => { if (taps === tapped.current) return; tapped.current = taps; if (opens) ask({ at: "more" }); }, [taps, opens, ask]);
  // Wischen geht auch über den Karten ins nächste Zimmer.
  useEffect(() => listenSwipes(place.current!, desk, () => undefined), [desk]);

  return (
    <div ref={place} className="wo-tagesplatz" style={{ width: wide ? Math.min(1700, width - 56) : Math.min(560, width - 24) }}>
      <WorkTable work={work} talk={talk} tasks={tasks} wide={wide} width={wide ? Math.min(1700, width - 56) : Math.min(560, width - 24)} here={here} asked={asked} onDone={desk.done} onTask={desk.show} onWeek={desk.week} />
    </div>
  );
}
