"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<unknown> };

/** Damon als App ablegen. Android und PC bieten einen Knopf, das iPhone nur den Weg von Hand. */
export function Install() {
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [state, setState] = useState<"unklar" | "drin" | "iphone">("unklar");

  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)").matches;
    if (standalone) setState("drin");
    else if (/iPhone|iPad/.test(navigator.userAgent)) setState("iphone");
    const remember = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallEvent);
    };
    const installed = () => setState("drin");
    addEventListener("beforeinstallprompt", remember);
    addEventListener("appinstalled", installed);
    return () => {
      removeEventListener("beforeinstallprompt", remember);
      removeEventListener("appinstalled", installed);
    };
  }, []);

  if (state === "drin") return <p>Damon liegt schon als App auf diesem Gerät.</p>;
  if (offer) {
    return (
      <div className="reihe">
        <button className="knopf" onClick={async () => { await offer.prompt(); setOffer(null); }}>Als App ablegen</button>
      </div>
    );
  }
  return state === "iphone" ? (
    <p>In Safari unten auf Teilen tippen, dann „Zum Home-Bildschirm“. Danach von dort öffnen, erst dann gibt es Hinweise.</p>
  ) : (
    <p>Im Browser-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.</p>
  );
}
