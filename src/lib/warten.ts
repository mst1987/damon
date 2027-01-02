/** Was schiefging, in einem Satz, den man zeigen kann. */
export class PushFailure extends Error {}

/** Wartet höchstens `ms`. Browser lassen Zusagen rund um Hinweise manchmal für immer offen. */
export function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PushFailure(message)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}
