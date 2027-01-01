"use client";

import { useEffect, useRef, useState } from "react";

import { Ant } from "@/components/ameise";
import { Damon, type Trick } from "@/components/damon";
import { useFigure } from "@/components/haut";
import type { FigureName } from "@/components/kopf";
import { turnPage, useRound, useTalkative } from "@/components/reden";
import type { Mood } from "@/lib/plan";

/** Wie lange eine Nummer dauert, in Millisekunden. Die Bewegungen dazu stehen in `nummern.css`. */
const LENGTH: Record<Trick, number> = {
  umsehen: 3800, gaehnen: 3400, kaugummi: 4600, musik: 6200, jojo: 4800, schoner: 6800, niesen: 3000,
  draengeln: 2000, salto: 1150, tanzen: 3360, platzt: 3600, hopst: 600, schwindlig: 2900, redet: 2600, zaubern: 5200, putzen: 4200, krabbeln: 4400,
};
const IDLE: Record<Exclude<Mood, "bereit">, readonly Trick[]> = {
  arbeitet: [],
  erinnert: ["draengeln", "umsehen"],
  fertig: ["salto", "tanzen"],
  schlaeft: ["platzt"],
};
/** Ist nichts los, hat jede Figur ihr eigenes Programm. */
const READY: Record<FigureName, readonly Trick[]> = {
  damon: ["umsehen", "gaehnen", "kaugummi", "musik", "jojo", "schoner", "niesen"],
  ameise: ["umsehen", "gaehnen", "musik", "zaubern", "putzen", "krabbeln", "niesen"],
};
/** Manche Nummer hat einen Ton, und der kommt nach so vielen Millisekunden. */
const SOUND: Partial<Record<Trick, [text: string, after: number]>> = {
  niesen: ["Hatschi!", 1750], gaehnen: ["Uaaah …", 0], schwindlig: ["Mir dreht sich alles …", 0],
  zaubern: ["Simsalabim!", 250],
};

const SAYS: Record<Mood, string[]> = {
  bereit: ["Bereit.", "Was liegt an?", "Ich hab den Tag im Blick.", "Sag Bescheid, ich trag’s ein."],
  arbeitet: ["Gleich fertig."],
  erinnert: ["Da wartet was!", "Fünf Minuten, dann ist es weg.", "Oder lieber später?"],
  fertig: ["Stark!", "Alles weg. Schön.", "Jetzt hast du Pause."],
  schlaeft: ["Zzz …", "Morgen wieder."],
};
const SEEN = "damon-gruss";
const pick = <T,>(list: readonly T[], not?: T): T => {
  const rest = list.filter((entry) => entry !== not);
  return rest[Math.floor(Math.random() * rest.length)] ?? list[0];
};
/** Die Zeichnung zur gewählten Figur. */
export function Body({ figure, ...rest }: { figure: FigureName; mood: Mood; trick?: Trick | null }) {
  return figure === "ameise" ? <Ant {...rest} /> : <Damon {...rest} />;
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Turn = { trick: Trick; round: number };

/** Sucht sich im Leerlauf alle paar Sekunden eine Nummer aus, nie zweimal dieselbe hintereinander. */
function useTricks(mood: Mood, onSound?: (text: string) => void) {
  const figure = useFigure();
  const [turn, setTurn] = useState<Turn | null>(null);
  const last = useRef<Trick>(undefined);
  const sound = useRef(onSound);
  useEffect(() => {
    sound.current = onSound;
  });

  useEffect(() => {
    if (turn) {
      const timer = setTimeout(() => setTurn(null), LENGTH[turn.trick]);
      return () => clearTimeout(timer);
    }
    const choice = mood === "bereit" ? READY[figure] : IDLE[mood];
    if (choice.length === 0 || calm()) return;
    const timer = setTimeout(() => {
      // Im Hintergrund lohnt sich keine Vorstellung.
      if (document.hidden) return setTurn(null);
      const trick = pick(choice, last.current);
      last.current = trick;
      setTurn({ trick, round: Date.now() });
      const [text, after] = SOUND[trick] ?? [];
      if (text) setTimeout(() => sound.current?.(text), after);
    }, 5000 + Math.random() * 6000);
    return () => clearTimeout(timer);
  }, [mood, turn, figure]);

  const play = (trick: Trick) => {
    last.current = trick;
    setTurn({ trick, round: Date.now() });
  };
  return { turn, play };
}

/** Damon ohne Bühne, etwa zur Begrüßung im Gespräch. Auch dort wird ihm langweilig. */
export function AliveDamon({ mood }: { mood: Mood }) {
  const { turn } = useTricks(mood);
  return <Body figure={useFigure()} mood={mood} trick={turn?.trick} />;
}

/**
 * Die Figur auf der Bühne. Antippen: Er hüpft und sagt etwas; wer nicht aufhört,
 * macht ihn schwindlig. Steht über ihm die grosse Sprechblase (`talks`), blättert
 * ein Tipp darin weiter.
 */
export function Figure({ mood, greeting, talks = false }: { mood: Mood; greeting?: string; talks?: boolean }) {
  const [says, setSays] = useState<{ text: string; ms: number } | null>(null);
  const { turn, play } = useTricks(mood, (text) => setSays({ text, ms: 1600 }));
  const figure = useFigure();
  const taps = useRef<number[]>([]);
  const round = useRound();
  const more = useTalkative();

  // Zu jedem neuen Satz bewegt er den Mund, zum ersten sobald er angekommen ist.
  const speak = useRef(play);
  useEffect(() => {
    speak.current = play;
  });
  const arrived = useRef(false);
  useEffect(() => {
    if (!talks || mood !== "bereit") return;
    const timer = setTimeout(() => speak.current("redet"), arrived.current ? 0 : 900);
    arrived.current = true;
    return () => clearTimeout(timer);
  }, [talks, round, mood]);

  useEffect(() => {
    if (!says) return;
    const timer = setTimeout(() => setSays(null), says.ms);
    return () => clearTimeout(timer);
  }, [says]);

  // Einmal je Gruss, nicht bei jedem Wechsel zurück auf die Seite.
  useEffect(() => {
    if (!greeting) return;
    try {
      if (sessionStorage.getItem(SEEN) === greeting) return;
      sessionStorage.setItem(SEEN, greeting);
    } catch {
      return;
    }
    const timer = setTimeout(() => setSays({ text: greeting, ms: 5200 }), 1300);
    return () => clearTimeout(timer);
  }, [greeting]);

  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((time) => now - time < 3000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      play("schwindlig");
      setSays({ text: SOUND.schwindlig![0], ms: LENGTH.schwindlig });
      return;
    }
    if (turn?.trick === "schwindlig") return;
    if (talks && more) return turnPage();
    play(mood === "schlaeft" ? "platzt" : pick(["hopst", "hopst", "salto"]));
    if (!talks) setSays({ text: pick(SAYS[mood], says?.text), ms: 2600 });
  };

  return (
    <>
      <button type="button" className="figur" aria-label={talks && more ? "Nächster Tipp von Damon" : "Damon antippen"} onClick={tap}>
        {/* Die neue Runde startet die Bewegung von vorn, auch wenn es dieselbe ist. */}
        <Body key={turn ? turn.round : "steht"} figure={figure} mood={mood} trick={turn?.trick} />
      </button>
      <p className="sagt" role="status">{says && <span key={says.text}>{says.text}</span>}</p>
    </>
  );
}
