import { AUFGABENBILDER } from "@/components/aufgabenbilder";
import { Figure } from "@/components/figur";
import { Icon } from "@/components/icon";
import { Fireworks, Scene } from "@/components/szene";
import { Drawing } from "@/components/ware";
import { isNewYear, position, type Phase, type Pin } from "@/lib/buehne";
import type { Mood } from "@/lib/plan";
import { symbolFor } from "@/lib/symbol";
import type { Now } from "@/lib/zeit";

const HOURS = ["09:00", "12:00", "15:00", "18:00", "21:00"];

/**
 * Damons Bühne: das Rheinufer zur Tageszeit, darüber steht, was gerade ansteht –
 * oder was Damon dazu sagt (`speech`). Er steht auf der Kaimauer, wo es gerade ist; die Aufgaben mit Uhrzeit sitzen
 * als Zeichen darin. Der gezeichnete Teil sagt nichts, was nicht auch als Text
 * dasteht.
 */
export function Stage({
  children,
  speech,
  mood,
  phase,
  now,
  pins = [],
  line = true,
  greeting,
}: {
  children: React.ReactNode;
  /** Die grosse Sprechblase über Damon. */
  speech?: React.ReactNode;
  mood: Mood;
  phase: Phase;
  now: Now;
  pins?: Pin[];
  /** Mit Tageslinie? Ohne sie steht Damon rechts. */
  line?: boolean;
  /** Sagt er beim ersten Blick am Tag. */
  greeting?: string;
}) {
  const share = line ? position(now.time) : 78;
  // Am Rand bleibt Damon ganz im Bild; der Strich darunter zeigt die genaue Stelle.
  const stand = Math.min(Math.max(share, 18), 81);
  const rows = pins.some((pin) => pin.row === 1) ? 2 : pins.length > 0 ? 1 : 0;

  return (
    <section
      className={`buehne ${phase} ${stand < 50 ? "platz-rechts" : "platz-links"}${line ? "" : " ohne-linie"}${speech ? " redet-gerade" : ""}`}
      style={{ "--jetzt": `${share}%`, "--steht": `${stand}%`, "--reihen": rows } as React.CSSProperties}
    >
      <div className="himmel" aria-hidden="true"><i className="gestirn" /></div>
      <Scene />
      {isNewYear(now) && <Fireworks />}
      <div className="inhalt">{children}</div>
      {speech}
      <div className="steg"><Figure mood={mood} greeting={greeting} talks={Boolean(speech)} facing={stand < 50 ? 1 : -1} /></div>
      <div className="kai" aria-hidden="true">
        {line && <i className="zeiger" />}
        {line && HOURS.map((hour) => (
          <span key={hour} className="stunde" style={{ left: `${position(hour)}%` }}>{Number(hour.slice(0, 2))}</span>
        ))}
        {pins.map((pin) => (
          <span key={pin.id} title={pin.title} className={pin.done ? "nadel weg" : "nadel"} style={{ left: `${pin.left}%`, "--reihe": pin.row } as React.CSSProperties}>
            {pin.done ? <Icon name="haken" size={17} /> : <Drawing shapes={AUFGABENBILDER[symbolFor(pin.title)]} size={25} />}
          </span>
        ))}
      </div>
    </section>
  );
}
