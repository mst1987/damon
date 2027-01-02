import { Ding } from "@/components/ding";
import { shownIn, signOf, waitsIn } from "@/components/projekte/stand";
import { Model, Sign } from "@/components/projekte/zeichen";
import { PROJECT_IDS, PROJECTS, type ProjectId } from "@/lib/projekte";
import type { Board } from "@/lib/tickets";
import { stateName } from "@/lib/tickets-regeln";
import { SCREEN_TONES } from "@/wohnung/projektfarben";

/** Was im Zimmer unten steht: je Projekt ein Einschub, der sagt, was als Nächstes dran ist, und dorthin führt. */
export function Slots({ board, active, onOpen }: { board: Board; active: ProjectId; onOpen: (id: ProjectId) => void }) {
  return (
    <nav className="pj-unten" aria-label="Projekte" data-deckt="">
      <ul>
        {PROJECT_IDS.map((id, n) => {
          const waits = waitsIn(board, id), first = shownIn(board, id, undefined), next = first && first.state !== "drin" ? first : null, { name } = PROJECTS[id];
          return (
            <li key={id}>
              <button type="button" className="pj-einschub mit-ding" aria-current={id === active || undefined} data-projekt={id} onClick={() => onOpen(id)}>
                <Ding of="einschub" seed={n * 7 + 3} />
                <i className="pj-schild mit-ding"><Ding of="platte" tone={SCREEN_TONES[id]} seed={n + 2} /><Model of={id} /></i>
                <span><b>{name}</b><em>{next ? <>{signOf(next, board.now.day) && `${stateName(next)}: `}{next.title}{!signOf(next, board.now.day) && `, ${stateName(next)}`}</> : "Nichts offen"}</em></span>
                <i className="pj-anzahl mit-ding" title={waits > 0 ? undefined : "Nichts wartet auf dich"}><Ding of="platte" tone={waits > 0 ? "#f5ad45" : "#4f9a78"} seed={n + 5} />{waits > 0 ? <>{waits}<span className="nur-vorlesen"> {waits === 1 ? "wartet" : "warten"} auf dich</span></> : <Sign name="haken" />}</i>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
