"use client";

import { useEffect, useRef } from "react";

/**
 * Ein Blatt, das am Handy von unten hereinkommt und am Rechner in der Mitte
 * liegt. Schliesst mit Escape, der Zurück-Geste, einem Tipp daneben oder wenn man
 * es am Griff nach unten zieht.
 */
export function Sheet({
  open,
  onClose,
  label,
  typing = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** Gleich ins erste Feld, etwa bei einer neuen Aufgabe. Sonst bleibt die Tastatur zu. */
  typing?: boolean;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) {
      element.showModal();
      if (!typing) element.focus();
    }
    if (!open && element?.open) element.close();
  }, [open, typing]);

  const pull = (distance: number) => {
    if (!dialog.current) return;
    // Am Finger folgt es sofort, erst losgelassen gleitet es wieder.
    Object.assign(dialog.current.style, distance > 0 ? { transform: `translateY(${distance}px)`, transition: "none" } : { transform: "", transition: "" });
  };

  return (
    <dialog
      ref={dialog}
      className="blatt"
      tabIndex={-1}
      aria-label={label}
      onClose={() => { pull(0); onClose(); }}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
    >
      <div
        className="griff"
        aria-hidden="true"
        onPointerDown={(event) => { start.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={(event) => { if (start.current !== null) pull(event.clientY - start.current); }}
        onPointerUp={(event) => {
          const distance = event.clientY - (start.current ?? event.clientY);
          start.current = null;
          if (distance > 80) onClose();
          else pull(0);
        }}
        onPointerCancel={() => { start.current = null; pull(0); }}
      />
      {children}
    </dialog>
  );
}
