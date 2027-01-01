import { GOLD, INK } from "@/components/kopf";

/** Die Striche, aus denen die Figuren bestehen. */

/** Eine Fläche mit Kontur. */
export function Ink({ d, fill, w = 3.2, ...rest }: { d: string; fill: string; w?: number } & React.SVGProps<SVGPathElement>) {
  return <path d={d} fill={fill} stroke={INK} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" {...rest} />;
}

/** Ein Strich, von Haus aus in Tusche. */
export function Line({ d, color = INK, w = 2.2, ...rest }: { d: string; color?: string; w?: number } & React.SVGProps<SVGPathElement>) {
  return <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" {...rest} />;
}

/** Ein Schlauch mit Kontur: Ärmel, Schweif. */
export function Tube({ d, color, w }: { d: string; color: string; w: number }) {
  return <><Line d={d} w={w + 6} /><Line d={d} w={w} color={color} /></>;
}

export const SPARK = "M0 -12C1.6 -3.4 3.4 -1.6 12 0C3.4 1.6 1.6 3.4 0 12C-1.6 3.4 -3.4 1.6 -12 0C-3.4 -1.6 -1.6 -3.4 0 -12Z";

export function Spark({ x, y, size = 1, color = "#fff", className }: { x: number; y: number; size?: number; color?: string; className?: string }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}><Ink className={className} d={SPARK} fill={color} w={2.6} /></g>;
}

/** Eine Schnecke für schwindlige Augen. */
export const SWIRL = `M0 0${Array.from({ length: 34 }, (_, step) => {
  const angle = step * 0.48;
  return `L${(Math.cos(angle) * angle * 0.92).toFixed(1)} ${(Math.sin(angle) * angle * 0.92).toFixed(1)}`;
}).join("")}`;

/** Der Strahlenkranz, wenn etwas geschafft ist. */
export function Rays() {
  return (
    <g className="m fertig strahlen">
      {Array.from({ length: 16 }, (_, index) => (
        <path key={index} d={index % 2 ? "M-3.4 -152L3.4 -152L0 -112Z" : "M-5 -166L5 -166L0 -108Z"} fill={index % 2 ? "#fff" : GOLD} transform={`translate(108 108) rotate(${index * 22.5 + 8})`} />
      ))}
    </g>
  );
}
