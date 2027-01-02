"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { runCall } from "@/aktionen";
import { OFFLINE } from "@/components/laeuft";
import type { Call, HomeState, Said, Shop } from "@/wohnung/vertrag";
import { Keeper, type Sent } from "@/wohnung/wagen";

/** Die Adresse des Ladens. Ein Hinweis oder später der Standort kann direkt hierher führen. */
export const SHOP = "/?ort=laden";
const KITCHEN = "/?zimmer=kueche";

/** So lange darf ein Haken unterwegs sein, dann gilt: kein Empfang. */
const PATIENCE_MS = 12_000;
async function send(call: Call): Promise<Sent> {
  const lost: Sent = { ok: false, text: OFFLINE, lost: true };
  if (!navigator.onLine) return lost;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Sent>((resolve) => { timer = setTimeout(() => resolve(lost), PATIENCE_MS); });
  try {
    return await Promise.race([runCall(call), late]);
  } catch {
    return lost;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Der Stand, wie ihn Wohnung und Laden sehen: der vom Server, und darüber, was
 * im Laden schon abgehakt, aber noch nicht angekommen ist (`wagen.ts`).
 */
export type Cart = {
  now: () => HomeState;
  watch: (show: (state: HomeState) => void) => () => void;
  mark: (id: string, cart: boolean) => Promise<Said>;
  clear: () => Promise<Said>;
  net: () => { waiting: number; stuck: boolean };
};
function createCart(first: HomeState) {
  let server = first;
  const watchers = new Set<(state: HomeState) => void>();
  const tells = () => { const state = keeper.over(server); for (const show of watchers) show(state); };
  const keeper: Keeper = new Keeper(send, tells);
  const cart: Cart = {
    now: () => keeper.over(server),
    watch(show) { watchers.add(show); return () => void watchers.delete(show); },
    mark: (id, inCart) => keeper.mark(id, inCart),
    clear: () => keeper.clear(),
    net: () => ({ waiting: keeper.waiting, stuck: keeper.stuck }),
  };
  return { cart, keeper, take(state: HomeState) { if (state === server) return; server = state; keeper.arrived(state); tells(); } };
}

export function useCart(state: HomeState): Cart {
  const [{ cart, keeper, take }] = useState(() => createCart(state));
  useEffect(() => take(state), [state, take]);
  useEffect(() => {
    // Wieder Empfang oder wieder in der App: gleich nachtragen, was noch wartet.
    const retry = () => { if (document.visibilityState === "visible") void keeper.flush(); };
    retry();
    addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => { removeEventListener("online", retry); document.removeEventListener("visibilitychange", retry); keeper.stop(); };
  }, [keeper]);
  return cart;
}

let entered = false;
/** In den Laden. Der Weg zurück führt immer in die Küche, auch mit der Zurück-Taste des Telefons. */
export function enterShop() {
  history.replaceState(null, "", KITCHEN);
  history.pushState(null, "", SHOP);
  entered = true;
}
export function leaveShop() {
  if (entered) history.back();
  else history.replaceState(null, "", KITCHEN);
  entered = false;
}

/** Der Laden auf dem ganzen Bildschirm, über der Wohnung. Gezeichnet wird er in `wohnung/laden.ts`. */
export function ShopPlace({ cart, run, onOpen }: { cart: Cart; run: (call: Call) => Promise<Said>; onOpen: () => void }) {
  const place = useRef<HTMLDivElement>(null);
  const ways = useRef({ run, onOpen });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    ways.current = { run, onOpen };
  }, [run, onOpen]);

  useEffect(() => {
    const host = document.createElement("div");
    host.className = "wohnung-leinwand";
    const mine = place.current!;
    mine.append(host);
    // Was darunter liegt, ist so lange weder mit Tab noch für Vorlesehilfen zu erreichen. Wer vorher schon gesperrt war, bleibt es auch nachher.
    const before = document.activeElement;
    const behind = [...mine.parentElement!.children].filter((one): one is HTMLElement => one instanceof HTMLElement && one !== mine && !one.inert);
    for (const one of behind) one.inert = true;
    let gone = false;
    let shop: Shop | null = null;
    const first = cart.now();
    const quiet = cart.watch((state) => shop?.update(state));
    void import("@/wohnung/laden")
      .then(({ mountShop }) => gone ? null : mountShop(host, first, { run: (call) => ways.current.run(call), mark: cart.mark, clear: cart.clear, net: cart.net, leave: leaveShop }))
      .then((opened) => {
        if (!opened) return;
        if (gone) return opened.stop();
        shop = opened;
        if (cart.now() !== first) shop.update(cart.now());
        ways.current.onOpen();
      })
      .catch((error: unknown) => {
        console.error("laden:", error);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      quiet();
      shop?.stop();
      host.remove();
      for (const one of behind) one.inert = false;
      // Zurück dorthin, wo man vorher war, etwa auf den Einkaufswagen in der Küche.
      const back = before instanceof HTMLElement && before !== document.body && before.isConnected ? before : behind.find((one) => one.tabIndex === -1);
      back?.focus({ preventScroll: true });
    };
  }, [cart]);

  return (
    <>
      <div ref={place} hidden={failed} />
      {failed && (
        <div className="wohnung-ersatz">
          <h2>Der Laden lässt sich gerade nicht öffnen.</h2>
          <p>Deine Einkaufsliste ist trotzdem da.</p>
          <Link className="knopf" href="/einkauf">Zur Einkaufsliste</Link>
        </div>
      )}
    </>
  );
}
