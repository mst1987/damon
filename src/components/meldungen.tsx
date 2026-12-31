"use client";

import { takeBack } from "@/aktionen";
import { Icon } from "@/components/icon";
import { dismiss, perform, useNotices } from "@/components/laeuft";

/** Die kurze Meldung unten: was geschehen ist, und der Weg zurück. */
export function Notices() {
  const notices = useNotices();
  return (
    <div className="meldungen" role="status">
      {notices.map(({ id, text, undo, error }) => (
        <p key={id} className={error ? "meldung schlecht" : "meldung"}>
          <Icon name={error ? "achtung" : "haken"} size={19} />
          <span>{text}</span>
          {undo ? (
            <button type="button" onClick={() => { dismiss(id); void perform(() => takeBack(undo)); }}>Rückgängig</button>
          ) : (
            <button type="button" className="weg" aria-label="Meldung schließen" onClick={() => dismiss(id)}>
              <Icon name="zu" size={17} />
            </button>
          )}
        </p>
      ))}
    </div>
  );
}
