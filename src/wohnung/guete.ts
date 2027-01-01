/**
 * Wie fein gemalt wird. Der Raum ist das Teuerste am Bild, deshalb bleibt er
 * liegen, solange sich nichts an ihm ändert. Bewegen wir uns, wird er etwas
 * gröber gemalt, und zwar **die ganze Bewegung lang gleich**; erst wenn alles
 * wieder steht, kommt das scharfe Bild, und es wird weich übergeblendet. Ein
 * Hin und Her dazwischen sähe man als Flackern. Alles hier ist rein.
 */
export type Paint = { /** 1 ist ganz fein. */ part: number; /** Weich über das alte blenden? */ soft: boolean };

/** So viele ruhige Bilder, bis es scharf wird. */
export const SETTLES = 8;
/** Entscheidet für jedes Bild, ob der Raum neu gemalt wird. */
export class Repaint {
  private key = ""; private part = 0; private calm = 0;
  next(key: string, motion: number): Paint | null {
    const changed = key !== this.key, alone = this.calm >= SETTLES; this.key = key;
    if (changed) {
      this.calm = 0;
      // Eine einzelne Änderung (das Licht rückt weiter, die Zeitung liegt wieder da) bleibt scharf.
      this.part = this.part === 0 || (this.part === 1 && alone) ? 1 : motion;
      return { part: this.part, soft: false };
    }
    this.calm += 1;
    if (this.part === 1 || this.calm < SETTLES) return null;
    this.part = 1; return { part: 1, soft: true };
  }
  /** Die Malfläche ist neu: alles vergessen. */
  reset() { this.key = ""; this.part = 0; this.calm = 0; }
}

/** So fein darf es in Bewegung sein, und so fein die ganze Leinwand. */
export const MOTION = [1, 0.85, 0.72, 0.6], CANVAS = [1, 0.85, 0.72];
const ROUND = 90, LATE = 21;
/** Zählt, ob das Gerät mitkommt. Geändert wird selten: nach 90 Bildern, und was einmal zu viel war, wird nicht wieder versucht. */
export class Pace {
  private motion = 2; private canvas = 0; private best = 0; private moving = { n: 0, late: 0 }; private resting = { n: 0, late: 0 };
  get part() { return MOTION[this.motion]; }
  get sharp() { return CANVAS[this.canvas]; }
  /** Ein Bild hat so viele Millisekunden gedauert. Sagt, ob sich die Leinwand ändern soll. */
  note(ms: number, moves: boolean): boolean {
    if (ms > 200) return false;
    const one = moves ? this.moving : this.resting; one.n += 1; if (ms > LATE) one.late += 1;
    if (one.n < ROUND) return false;
    const share = one.late / one.n; one.n = one.late = 0;
    if (moves) { if (share > 0.4) { this.best = Math.min(MOTION.length - 1, this.motion + 1); this.motion = this.best; } else if (share < 0.06 && this.motion > this.best) this.motion -= 1; return false; }
    if (share > 0.7 && this.canvas < CANVAS.length - 1) { this.canvas += 1; return true; }
    return false;
  }
}
