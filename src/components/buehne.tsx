"use client";

import { useEffect, useState } from "react";

import { Damon } from "@/components/damon";
import { Icon } from "@/components/icon";
import { position, type Phase, type Pin } from "@/lib/buehne";
import type { Mood } from "@/lib/plan";
import { symbolFor } from "@/lib/symbol";

const SAYS: Record<Mood, string[]> = {
  bereit: ["Bereit.", "Was liegt an?", "Ich hab den Tag im Blick."],
  arbeitet: ["Gleich fertig."],
  erinnert: ["Da wartet was!", "Fünf Minuten, dann ist es weg."],
  fertig: ["Stark!", "Alles weg. Schön."],
  schlaeft: ["Zzz", "Morgen wieder."],
};

const HOURS = ["09:00", "12:00", "15:00", "18:00", "21:00"];

/**
 * Damons Bühne. Er steht auf der Tageslinie, wo es gerade ist; Himmel, Sonne
 * und Mond folgen der Uhrzeit, die Aufgaben liegen als Zeichen im Boden.
 * Der gezeichnete Teil sagt nichts, was nicht auch als Text dasteht.
 */
export function Stage({
  children,
  mood,
  phase,
  time,
  pins = [],
  line = true,
}: {
  children: React.ReactNode;
  mood: Mood;
  phase: Phase;
  time: string;
  pins?: Pin[];
  line?: boolean;
}) {
  const [says, setSays] = useState<string | null>(null);
  useEffect(() => {
    if (!says) return;
    const timer = setTimeout(() => setSays(null), 2400);
    return () => clearTimeout(timer);
  }, [says]);

  const now = position(time);
  // Am Rand bleibt Damon ganz im Bild; der Strich darunter zeigt die genaue Stelle.
  const stand = Math.min(Math.max(now, 13), 87);
  // Sonne und Sprechblase nehmen die Seite, auf der mehr Platz ist.
  const right = (line ? stand : 76) < 50;
  const rows = pins.some((pin) => pin.row === 1) ? 2 : pins.length > 0 ? 1 : 0;

  return (
    <section
      className={`buehne ${phase} ${right ? "platz-rechts" : "platz-links"}${line ? "" : " ohne-linie"}`}
      style={{ "--jetzt": `${line ? now : 76}%`, "--steht": `${line ? stand : 76}%`, "--reihen": rows } as React.CSSProperties}
    >
      <div className="himmel" aria-hidden="true">
        <i className="gestirn" />
        <i className="wolke" />
        <i className="wolke zwei" />
        {[12, 27, 41, 58, 69, 83, 93].map((left, index) => (
          <i key={left} className="stern" style={{ left: `${left}%`, top: `${8 + ((index * 23) % 47)}%`, animationDelay: `${-index * 0.7}s` }} />
        ))}
        <svg className="huegel" viewBox="0 0 1000 120" preserveAspectRatio="none">
          <path d="M0 74C140 20 270 26 400 66S680 92 780 48 930 26 1000 52V120H0Z" className="hinten" />
          <path d="M0 98C160 66 300 104 470 92S760 60 1000 96V120H0Z" className="vorn" />
        </svg>
      </div>
      <div className="inhalt">{children}</div>
      <div className="steg">
        <button type="button" className="figur" aria-label="Damon antippen" onClick={() => setSays(SAYS[mood][Math.floor(Math.random() * SAYS[mood].length)])}>
          <Damon key={says ? "hopst" : "steht"} mood={mood} hop={says !== null} />
        </button>
        <p className="sagt" role="status">{says && <span>{says}</span>}</p>
      </div>
      <div className="boden" aria-hidden="true">
          {line && <i className="zeiger" />}
          {line && HOURS.map((hour) => (
            <span key={hour} className="stunde" style={{ left: `${position(hour)}%` }}>{Number(hour.slice(0, 2))}</span>
          ))}
          {pins.map((pin) => (
            <span key={pin.id} title={pin.title} className={pin.done ? "nadel weg" : "nadel"} style={{ left: `${pin.left}%`, "--reihe": pin.row } as React.CSSProperties}>
              <Icon name={symbolFor(pin.title)} size={18} />
            </span>
          ))}
      </div>
    </section>
  );
}
