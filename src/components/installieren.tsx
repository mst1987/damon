"use client";

import { useEffect, useState } from "react";

import { Icon } from "@/components/icon";

type InstallEvent = Event & { prompt: () => Promise<unknown> };

/** Damon als App ablegen. Android und PC bieten einen Knopf, das iPhone nur den Weg von Hand. */
export function Install() {
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [state, setState] = useState<"unklar" | "drin" | "iphone">("unklar");

  useEffect(() => {
    if (matchMedia("(display-mode: standalone)").matches) setState("drin");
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

  if (state === "drin") return <p>Damon liegt schon als App auf diesem Gerät. Lang auf sein Symbol drücken führt direkt zum Einkauf und ins Gespräch.</p>;
  if (offer) {
    return (
      <>
        <p>Als App startet Damon ohne Browserleiste und darf sich melden.</p>
        <button type="button" className="knopf klein" onClick={async () => { await offer.prompt(); setOffer(null); }}>
          <Icon name="plus" size={18} />Als App ablegen
        </button>
      </>
    );
  }
  return state === "iphone" ? (
    <p>In Safari unten auf Teilen tippen, dann „Zum Home-Bildschirm“. Danach von dort öffnen, erst dann gibt es Hinweise.</p>
  ) : (
    <p>Im Browser-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.</p>
  );
}
