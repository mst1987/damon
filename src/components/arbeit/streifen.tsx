import { BLUE, classes, COAL, GREEN, LIGHT, PALE, SAND, YELLOW } from "@/components/arbeit/blatt";
import { PAPER, Rim } from "@/components/zettel/papier";
import type { Timed } from "@/lib/arbeit-blick";
import { BLOCK_NAMES, minutesOf, spoken, type Block, type BlockKind } from "@/lib/arbeitstag";
import { toMinutes } from "@/lib/zeit";

export const BLOCK_COLORS: Record<BlockKind, string> = { start: PAPER, focus: GREEN, pause: "none", reviews: BLUE, lunch: SAND, buffer: PAPER, meeting: COAL, appointment: COAL, small: LIGHT, close: PAPER };
export const isDark = (kind: BlockKind) => kind === "meeting" || kind === "appointment";
/** So breit ist ein Buchstabe etwa, und so weit müssen zwei Uhrzeiten auseinander stehen. */
const LETTER = { tall: 7.1, wide: 8.9 }, APART = { tall: 38, wide: 52 };

/** Welche Uhrzeiten darunter stehen: Anfang und Ende immer, Mittag und Meeting, wenn Platz ist. */
function hours(blocks: readonly Block[], width: number, apart: number): { time: string; x: number; side: "links" | "mitte" | "rechts" }[] {
  const from = blocks[0].from, to = blocks.at(-1)!.to, at = (time: string) => ((toMinutes(time) - toMinutes(from)) / (toMinutes(to) - toMinutes(from))) * width;
  const marks: ReturnType<typeof hours> = [{ time: from, x: 0, side: "links" }, { time: to, x: width, side: "rechts" }], inner: typeof marks = [];
  for (const kind of ["meeting", "lunch"] as const) {
    const one = blocks.find((block) => block.kind === kind); if (!one) continue;
    let x = at(one.from); const near = inner[0];
    // Liegen beide dicht beieinander, rücken sie ein wenig voneinander weg.
    if (near && Math.abs(near.x - x) < apart) { const push = (apart - Math.abs(near.x - x)) / 2; if (push > 8) continue; near.x += near.x > x ? push : -push; x -= near.x > x ? push : -push; }
    if (x > apart * 1.4 && x < width - apart * 1.4) inner.push({ time: one.from, x, side: "mitte" });
  }
  return [...marks, ...inner];
}

/** Der Tag als Band: Was läuft, ist gelb und steht höher, was war, ist blass. Eine Pause ist eine Lücke. */
export function DayBand({ blocks, now, width, wide, tasks, onOpen, onTask }: { blocks: readonly Block[]; now: string; width: number; wide: boolean; tasks: readonly Timed[]; onOpen: () => void; onTask?: (id: string) => void }) {
  const from = toMinutes(blocks[0].from), all = toMinutes(blocks.at(-1)!.to) - from, form = wide ? "wide" : "tall", x = (time: string) => ((toMinutes(time) - from) / all) * width, running = blocks.find((one) => one.from <= now && one.to > now);
  return (
    <div className="az-band" style={{ width }}>
      {blocks.map((block) => {
        const { kind } = block, w = (minutesOf(block) / all) * width, runs = block === running, past = block.to <= now; if (kind === "pause" && !runs) return null;
        const name = BLOCK_NAMES[kind], flat = w >= name.length * LETTER[form] + 6, upright = !flat && wide && w >= 19 && name.length <= 5;
        return (
          <span key={block.from} className={classes("az-stueck", "az-blatt", runs && "az-laeuft", past && "az-vorbei", isDark(kind) && !past && !runs && "az-dunkel", upright && "az-hochkant")} style={{ left: x(block.from), width: Math.max(4, w) }}>
            <Rim seed={toMinutes(block.from) % 97} edge={w < 14 ? 2.2 : 3.2} color={runs ? YELLOW : past ? PALE : BLOCK_COLORS[kind]} />
            {(flat || upright) && <b>{name}</b>}
          </span>
        );
      })}
      {hours(blocks, width, APART[form]).map(({ time, x: at, side }) => <small key={side + time} data-seite={side} style={side === "rechts" ? { right: 0 } : { left: at }}>{spoken(time)}</small>)}
      <button type="button" className="az-band-knopf" aria-label={`Dein Tag: ${running ? `${BLOCK_NAMES[running.kind]} bis ${spoken(running.to)}` : "ansehen"}`} onClick={onOpen} />
      {/* Was vor dem Anfang oder nach Feierabend liegt, steckt am Rand, damit es nicht untergeht. */}
      {tasks.map(({ id, title, time, done }) => <button key={id} type="button" className={classes("az-marke", done && "az-erledigt", !done && time < now && "az-faellig")} style={{ left: Math.max(7, Math.min(width - 7, x(time))) }} aria-label={`${spoken(time)} ${title}${done ? ", erledigt" : ""}`} title={`${spoken(time)} ${title}`} onClick={() => (onTask ? onTask(id) : onOpen())} />)}
    </div>
  );
}
