import { AUFGABENBILDER } from "@/components/aufgabenbilder";
import { Drawing } from "@/components/ware";
import { symbolFor, TONES } from "@/lib/symbol";

/** Das Bild zu einer Aufgabe auf seinem farbigen Grund: daran erkennt man sie, bevor man sie liest. */
export function Tile({ title, size = 46 }: { title: string; size?: number }) {
  const symbol = symbolFor(title);
  return (
    <span className="zeichen" style={{ "--ton": TONES[symbol], width: size, height: size } as React.CSSProperties}>
      <Drawing shapes={AUFGABENBILDER[symbol]} size={Math.round(size * 0.74)} />
    </span>
  );
}
