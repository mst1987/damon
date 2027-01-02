"use client";

import { across, Sentence } from "@/components/zettel/bausteine";
import { Entry } from "@/components/zettel/eintrag";
import { INK, PAPER, RED, Rim } from "@/components/zettel/papier";
import { useDesk, type Look } from "@/components/zettel/pult";
import { atHome, dotsOf, gapFor, hangFlags, inOrder, shareOf, splitDay, STRIP } from "@/lib/zettel";
import type { HomeState, Slip } from "@/wohnung/vertrag";

/** Zeilenhöhe, Breite eines Fähnchens und wie viel der Streifen selbst braucht. */
const ROW = 62, FLAG = 200, GAP = 8, TOP = 52, PAD = 8;

/** Der Tag von sechs bis Mitternacht: gelb, was vorbei ist, blau, was schon vergeben ist, die Sonne steht auf jetzt, ein Punkt je Aufgabe. */
function Scale({ slips, blocks, width, wide }: { slips: readonly Slip[]; blocks: HomeState["blocks"]; width: number; wide: boolean }) {
  const { now } = useDesk(), high = wide ? 38 : 30, at = (share: number) => PAD + share * (width - 2 * PAD), sun = at(shareOf(now.time)), r = wide ? 15 : 10, size = wide ? 5 : 3.6, hours = Array.from({ length: STRIP.to - STRIP.from + 1 }, (_, n) => STRIP.from + n), x = (hour: number) => at((hour - STRIP.from) / (STRIP.to - STRIP.from));
  // Der Name eines Blocks steht neben den Stundenzahlen. Ist dafür kein Platz, geht er vor und die Zahl darunter fällt weg.
  const numbers = hours.filter((hour) => hour % 3 === 0 && hour > STRIP.from && hour < STRIP.to && Math.abs(x(hour) - sun) > (wide ? 34 : 22)), side = wide ? 20 : 12, letter = wide ? 8.2 : 6.8, lit = [sun - r - 6, sun + r + 6] as const;
  const named = blocks.map((block) => { const from = at(shareOf(block.from)), to = at(shareOf(block.to)), long = block.name.length * letter, inset = wide ? 14 : 8; return { ...block, l: from, r: to, long, x: gapFor(from + inset, to - 6, long, [...numbers.map((hour) => [x(hour) - side, x(hour) + side] as const), lit]) ?? gapFor(from + inset, to - 6, long, [lit]) }; });
  const clear = numbers.filter((hour) => named.every((one) => one.x === null || x(hour) + side / 2 < one.x || x(hour) - side / 2 > one.x + one.long));
  return (
    <div className="zt-tagband zt-blatt" style={{ width }}>
      <Rim seed={11} edge={wide ? 5 : 3.4} />
      <svg width={width} height={high} viewBox={`0 0 ${width} ${high}`} role="img" aria-label={`Der Tag von 6 bis 24 Uhr, jetzt ist es ${now.time} Uhr`}>
        <path fill="#ffdf6b" d={`M3 3H${sun}V${high - 4}H3Z`} />
        {named.map(({ from, to, name, l, r, x }) => <g key={from}><title>{`${name}, ${from} bis ${to} Uhr`}</title><path fill="#a9cdea" stroke={INK} strokeWidth="2" d={`M${l} 3H${r}V${high - 4}H${l}Z`} />{x !== null && <text className="zt-block" x={x} y={wide ? 20 : 15}>{name}</text>}</g>)}
        {hours.map((hour) => <path key={hour} d={`M${x(hour)} ${high - 3}V${high - (hour % 3 ? 6 : 9)}`} stroke={INK} strokeWidth={hour % 3 ? 1.3 : 2} />)}
        {clear.map((hour) => <text key={hour} x={x(hour)} y={wide ? 20 : 15} textAnchor="middle">{hour}</text>)}
        {dotsOf(slips, now).map(({ id, share, done, late }) => (done ? <path key={id} d={`M${at(share) - 4} ${high - 5}L${at(share) + 4} ${high - 8}`} stroke={RED} strokeWidth="3.4" strokeLinecap="round" /> : <circle key={id} cx={at(share)} cy={high - 6} r={size} fill={late ? "#ffb72e" : INK} stroke={INK} strokeWidth="1.6" />))}
        <circle cx={Math.min(Math.max(sun, r + 2), width - r - 3)} cy={high / 2 - 1} r={r} fill="#ffd23f" stroke={INK} strokeWidth="2.4" />
        <text x={Math.min(Math.max(sun, r + 2), width - r - 3)} y={high / 2 + (wide ? 4.5 : 3.6)} textAnchor="middle">{Number(now.time.slice(0, 2))}</text>
      </svg>
    </div>
  );
}

const FlagOf = ({ slip, wide, css }: { slip: Slip; wide: boolean; css?: React.CSSProperties }) => <Entry slip={slip} size={wide ? 36 : 30} paper={PAPER} className="zt-fahne" css={css}><Sentence slip={slip} /></Entry>;

/** Heute: oben der Tag als Streifen, darunter hängen die Aufgaben, am PC jede an ihrer Uhrzeit. */
export function DayStrip({ state, kept, wide, width, high }: Look) {
  const { now, blocks } = state, today = atHome(state), all = inOrder(today, now, kept);
  if (!wide) return <><Scale slips={today} blocks={blocks} width={width} wide={false} /><div className="zt-fahnen zt-zwei zt-lauf">{all.map((slip) => <FlagOf key={slip.id} slip={slip} wide={false} />)}</div></>;

  const { timed, loose } = splitDay(today, now, kept), lanes = Math.max(1, Math.floor((high - TOP + GAP) / ROW)), full = across(width), columns = loose.length === 0 ? 0 : loose.length <= lanes || full < 1300 ? 1 : 2, aside = columns * (FLAG + GAP), long = full - (columns ? aside + 16 : 0);
  const flags = loose.length <= columns * lanes ? hangFlags(timed, { width: long - 2 * PAD, flag: FLAG, gap: GAP, lanes }) : null;
  // Wird es zu voll, liegt alles als dichte Liste unter dem Streifen.
  if (!flags) return <><Scale slips={today} blocks={blocks} width={full} wide /><div className="zt-fahnen zt-dicht zt-lauf" style={{ width: full, maxHeight: lanes * ROW + 2, gridTemplateColumns: `repeat(${Math.floor((full + GAP) / (FLAG + GAP))}, 1fr)` }}>{all.map((slip) => <FlagOf key={slip.id} slip={slip} wide />)}</div></>;

  const rows = Math.max(1, ...flags.map(({ lane }) => lane + 1), Math.ceil(loose.length / Math.max(1, columns))), tall = TOP + rows * ROW - GAP;
  return (
    <div className="zt-tag" style={{ width: full, height: tall }}>
      <div className="zt-bahn" style={{ width: long }}>
        <svg className="zt-faden" width={long} height={tall} aria-hidden="true">{flags.map(({ slip, x, at, lane }) => { const top = TOP + lane * ROW; return <path key={slip.id} d={`M${at + PAD} 36C${at + PAD} ${top - 12} ${x + 20} ${top - 22} ${x + 20} ${top + 4}`} />; })}</svg>
        <Scale slips={today} blocks={blocks} width={long} wide />
        {flags.map(({ slip, x, lane }) => <FlagOf key={slip.id} slip={slip} wide css={{ position: "absolute", left: x, top: TOP + lane * ROW, width: FLAG }} />)}
      </div>
      {columns > 0 && (
        <section className="zt-ohne" style={{ width: aside }} aria-label="Ohne Uhrzeit">
          <h4 className="zt-blatt"><Rim seed={23} edge={4} />Ohne Uhrzeit</h4>
          <div className="zt-fahnen" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>{loose.map((slip) => <FlagOf key={slip.id} slip={slip} wide />)}</div>
        </section>
      )}
    </div>
  );
}
