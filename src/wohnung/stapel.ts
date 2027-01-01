import { strikeOf } from "@/wohnung/strich";
import type { P2 } from "@/wohnung/pinsel";
import type { Slip } from "@/wohnung/vertrag";

/**
 * Die Zettel, die in einem Zimmer schweben, als Stapel: der vorderste ist der,
 * um den es geht. Kommt ein neuer Stand, behält jeder Zettel sein Papier und
 * seinen Platz; was dazukommt, fliegt herein, was verschwindet, fliegt davon.
 */
export type Leaf<Paper> = {
  slip: Slip; seed: number; paper: Paper; version: number;
  /** Der Strich, mit dem er erledigt wurde, oder der gerade gezogen wird. */
  strike: P2[] | null;
  /** Von 0 bis 1: schon da, hochgehoben, davongeflogen. */
  here: number; lift: number; gone: number;
  held: boolean; leaves: boolean; /** Zeigt beim Ziehen durch den Tag eine andere Uhrzeit. */ head?: string;
};

let seeds = 1;
export class Stack<Paper> {
  leaves: Leaf<Paper>[] = [];
  /** Welcher vorn liegt (`goal`), und wo der Stapel gerade ist (`at`). */
  goal = 0; at = 0; speed = 0;
  private filled = false;
  constructor(private readonly make: () => Paper, private readonly paint: (leaf: Leaf<Paper>) => void) {}

  /** Die, die bleiben. Was davonfliegt, zählt nicht mehr mit. */
  get here() { return this.leaves.filter(({ leaves }) => !leaves); }
  get front(): Leaf<Paper> | null { return this.here[Math.round(this.goal)] ?? null; }
  indexOf(leaf: Leaf<Paper>) { const n = this.here.indexOf(leaf); return n >= 0 ? n : this.leaves.indexOf(leaf); }
  find(id: string) { return this.here.find(({ slip }) => slip.id === id) ?? null; }
  repaint(leaf: Leaf<Paper>) { leaf.version += 1; this.paint(leaf); }
  /** Nach vorn holen. */
  show(id: string) { const n = this.here.findIndex(({ slip }) => slip.id === id); if (n >= 0) this.goal = n; return n >= 0; }
  move(by: number) { this.goal = Math.max(0, Math.min(this.here.length - 1, Math.round(this.goal) + by)); }

  /** Gleicht den Stapel mit dem neuen Stand ab. Der vorderste bleibt vorn, auch wenn sich die Reihenfolge ändert. */
  fill(slips: readonly Slip[]) {
    const front = this.front?.slip.id, old = new Map(this.here.map((leaf) => [leaf.slip.id, leaf])), leaving = this.leaves.filter((leaf) => leaf.leaves || !slips.some(({ id }) => id === leaf.slip.id));
    for (const leaf of leaving) leaf.leaves = true;
    const next = slips.map((slip): Leaf<Paper> => {
      const leaf = old.get(slip.id);
      if (!leaf) {
        seeds += 5;
        const fresh: Leaf<Paper> = { slip, seed: (seeds % 997) + 2, paper: this.make(), version: 0, strike: null, here: this.filled ? 0 : 1, lift: 0, gone: 0, held: false, leaves: false };
        if (slip.done) fresh.strike = strikeOf(fresh.seed);
        this.repaint(fresh);
        return fresh;
      }
      const same = JSON.stringify(leaf.slip) === JSON.stringify(slip), { done } = leaf.slip;
      leaf.slip = slip;
      if (slip.done && !leaf.strike) leaf.strike = strikeOf(leaf.seed); else if (!slip.done && done) leaf.strike = null;
      if (!same) this.repaint(leaf);
      return leaf;
    });
    this.leaves = [...next, ...leaving];
    const at = next.findIndex(({ slip }) => slip.id === front);
    if (at >= 0 && at !== this.goal) { this.at += at - this.goal; this.goal = at; }
    // Beim ersten Mal liegt vorn, was noch offen ist.
    if (!this.filled) this.goal = this.at = Math.max(0, next.findIndex(({ slip }) => !slip.done));
    this.goal = Math.max(0, Math.min(next.length - 1, this.goal));
    this.filled = true;
  }
  /** Ein Bild weiter. */
  step(dt: number, held = false) {
    for (const leaf of this.leaves) {
      leaf.here = Math.min(1, leaf.here + dt / 0.7); leaf.lift += ((leaf.held ? 1 : 0) - leaf.lift) * (1 - Math.exp(-dt * 12));
      if (leaf.leaves) leaf.gone = Math.min(1, leaf.gone + dt / 0.6);
    }
    this.leaves = this.leaves.filter(({ gone }) => gone < 1);
    if (held) { this.speed = 0; return; }
    for (let n = 0; n < 3; n += 1) { this.speed += ((this.goal - this.at) * 90 - 17 * this.speed) * (dt / 3); this.at += this.speed * (dt / 3); }
  }
}
