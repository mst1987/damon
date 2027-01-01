import { INK } from "@/components/kopf";
import { WAREN, type Shape, type Ware } from "@/components/waren";

const KONTUR = 3.6;

/** Der Umriss darunter: dieselbe Form in Tusche, ringsum etwas dicker. Was nur auf der Ware liegt, braucht keinen. */
function Outline({ shape }: { shape: Shape }) {
  const [kind, d] = shape;
  if (kind === "s") return shape[4] !== undefined || shape[2] === "#fff" ? null : <path d={d} fill="none" strokeWidth={shape[3] + KONTUR} />;
  return kind === "f" && shape[3] !== undefined ? null : <path d={d} strokeWidth={KONTUR} />;
}

function Paint({ shape }: { shape: Shape }) {
  const [kind, d, color] = shape;
  if (kind === "f") return <path d={d} fill={color} opacity={shape[3]} />;
  if (kind === "s") {
    return <path d={d} fill="none" stroke={color} strokeWidth={shape[3]} opacity={shape[4]} strokeLinecap="round" strokeLinejoin="round" />;
  }
  return <><path d={d} fill={color} /><path d={d} fill="url(#sichel)" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" /></>;
}

/** Ein kleines Bild aus Körpern, Flächen und Strichen: Tuschekontur, Farbe, harter Schatten. */
export function Drawing({ shapes, size = 60 }: { shapes: readonly Shape[]; size?: number }) {
  return (
    <svg className="ware" aria-hidden="true" width={size} height={size} viewBox="0 0 64 64">
      <g fill={INK} stroke={INK} strokeLinecap="round" strokeLinejoin="round">
        {shapes.map((shape, index) => <Outline key={index} shape={shape} />)}
      </g>
      {shapes.map((shape, index) => <Paint key={index} shape={shape} />)}
    </svg>
  );
}

/** Eine Ware aus dem Regal. Die Zeichnungen stehen in `waren.ts`. */
export const Product = ({ ware, size }: { ware: Ware; size?: number }) => <Drawing shapes={WAREN[ware]} size={size} />;
