import type { V3 } from "@/figur3d/mathe";
import { lensFor, type Frame } from "@/wohnung/kamera";
import type { Camera } from "@/wohnung/welt";

/**
 * Wo wir stehen, solange der Essensplan offen ist: vor Damon, so dass sein Kopf
 * über der Platte zu sehen ist. Steht der Kühlschrank offen, rückt er am breiten
 * Bildschirm nach links daneben. Rein, damit es sich nachrechnen lässt.
 */
/** So viel vom Bild bleibt über der Platte frei (`--kante` in `essen.css`). */
export const STRIP = { wide: 0.336, tall: 0.305 };
/** Bis hier geht sein Kopf herunter, als Teil seiner Höhe; darunter kommt der Kragen. */
const CHIN = 0.5, PITCH = -0.075;
/** Wo er neben dem offenen Kühlschrank steht, von links gezählt. Ein Stück gehen wir dafür zur Seite, den Rest dreht sich nur der Blick: Weiter drüben stünden wir hinter der Wand. */
const BESIDE = 0.135, SIDESTEP = 0.7;

export function planCamera({ him, head, x = 0, y = 0 }: { him: V3; /** So hoch ist er. */ head: number; /** Kopf bewegen, von -1 bis 1. */ x?: number; y?: number }, frame: Frame, fridge: boolean): Camera {
  const { wide, aspect } = frame, fov = lensFor(frame), tan = Math.tan(fov / 2), beside = fridge && wide;
  // So gross wird er: am Telefon kleiner, weil darüber noch die Blase Platz braucht.
  const away = head / (2 * tan * (beside ? 0.52 : wide ? 0.54 : 0.34));
  // Diese Stelle an ihm soll auf dieser Höhe im Bild stehen, von oben gezählt.
  const [spot, at] = beside ? [0, 0.865] : [CHIN, wide ? STRIP.wide + 0.006 : STRIP.tall + 0.005], angle = PITCH + Math.atan((1 - 2 * at) * tan);
  const left = beside ? (1 - 2 * BESIDE) * tan * aspect : 0, aside = Math.min(left * away, SIDESTEP), turn = Math.atan(left) - Math.atan(aside / away);
  return { eye: [him[0] + aside + 0.12 * x, him[1] + head * spot - Math.tan(angle) * away - 0.05 * y, him[2] + away], yaw: turn - (0.12 * x) / away, pitch: PITCH - 0.003 * y, fov };
}
