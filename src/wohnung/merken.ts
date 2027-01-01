import { paintingTime } from "@/wohnung/gemaelde";

/**
 * Was Damon weiterführt, wenn man die App zumacht: sein Bild. Er malt auch,
 * wenn niemand zuschaut; kommt man wieder, ist es weiter, und irgendwann steht
 * ein neues auf der Staffelei.
 */
export type Easel = { picture: number; /** So lange malt er schon daran, in Sekunden. */ seconds: number };
type Kept = Easel & { /** Wann zuletzt nachgesehen wurde, in Millisekunden. */ seen: number };

/** So lange ruht er sich nach einem Bild aus, bevor er ein neues anfängt. */
const REST = 30 * 60, DAY = 24 * 60 * 60;
export const isPainted = ({ picture, seconds }: Easel) => seconds >= paintingTime(picture);

/** Was in der Zwischenzeit geschehen ist. */
export function catchUp({ picture, seconds, seen }: Kept, now: number): Easel {
  let left = Math.min(DAY, Math.max(0, (now - seen) / 1000)), at = { picture, seconds };
  for (let n = 0; n < 60 && left > 0; n += 1) {
    const open = Math.max(0, paintingTime(at.picture) - at.seconds);
    if (left < open) return { ...at, seconds: at.seconds + left };
    left -= open; at = { ...at, seconds: paintingTime(at.picture) };
    if (left < REST) return at;
    left -= REST; at = { picture: at.picture + 1, seconds: 0 };
  }
  return at;
}

const KEY = "damon.wohnung";
const isKept = (value: unknown): value is Kept => { const one = value as Kept | null; return typeof one === "object" && one !== null && [one.picture, one.seconds, one.seen].every((n) => Number.isFinite(n) && n >= 0) && Number.isInteger(one.picture); };
/** Liest den Stand. Beim allerersten Mal ist ein Bild schon halb fertig. */
export function recall(now = Date.now()): Easel {
  try { const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (isKept(kept)) return catchUp(kept, now); } catch { /* Gesperrter Speicher: Dann fängt er eben von vorn an. */ }
  return { picture: 0, seconds: paintingTime(0) * 0.45 };
}
export function keep(easel: Easel, now = Date.now()) { try { localStorage.setItem(KEY, JSON.stringify({ ...easel, seen: now } satisfies Kept)); } catch { /* ebenso */ } }

const ALOUD = "damon.laut";
export const wantsAloud = () => { try { return localStorage.getItem(ALOUD) === "1"; } catch { return false; } };
export const setAloud = (on: boolean) => { try { localStorage.setItem(ALOUD, on ? "1" : "0"); } catch { /* ebenso */ } };
