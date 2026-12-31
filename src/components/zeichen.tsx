import { Icon } from "@/components/icon";
import { symbolFor, TONES } from "@/lib/symbol";

/** Das farbige Plättchen vor einer Aufgabe. */
export function Tile({ title, size = 38 }: { title: string; size?: number }) {
  const symbol = symbolFor(title);
  return (
    <span className="zeichen" style={{ "--ton": TONES[symbol], width: size, height: size } as React.CSSProperties}>
      <Icon name={symbol} size={Math.round(size * 0.55)} />
    </span>
  );
}
