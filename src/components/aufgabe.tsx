import { complete, drop, editTask, move, reopen } from "@/aktionen";
import { ActionForm, Submit } from "@/components/formular";
import { isLate, type PlanItem } from "@/lib/plan";
import { relativeDay, type Now } from "@/lib/zeit";

function Check() {
  return (
    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26">
      <circle cx="13" cy="13" r="11.5" />
      <path d="M8 13.5l3.5 3.5L18.5 9.5" />
    </svg>
  );
}

const hint = (item: PlanItem) =>
  item.source === "haushalt" ? "Haushalt" : item.routine ? "Routine" : null;

/** Titel, Tag und Uhrzeit – für neue Aufgaben und zum Ändern. */
export function TaskFields({ item, day }: { item?: PlanItem; day?: string }) {
  return (
    <>
      <label className="breit">
        Was ist zu tun?
        <input name="titel" required maxLength={120} defaultValue={item?.title} autoComplete="off" />
      </label>
      <label>
        Tag
        <input type="date" name="tag" defaultValue={item ? (item.day ?? "") : day} />
      </label>
      <label>
        Uhrzeit
        <input type="time" name="uhrzeit" defaultValue={item?.time ?? ""} />
      </label>
    </>
  );
}

export function OpenTask({ item, now, showDay = false }: { item: PlanItem; now: Now; showDay?: boolean }) {
  const own = item.source === "damon";
  const late = isLate(item, now);
  const when = [
    item.day && (showDay || item.day < now.day) ? relativeDay(item.day, now.day) : null,
    hint(item),
  ].filter(Boolean);

  return (
    <li className={late ? "aufgabe spaet" : "aufgabe"}>
      <ActionForm action={complete}>
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="quelle" value={item.source} />
        <Submit className="haken" label={`${item.title} abhaken`}>
          <Check />
        </Submit>
      </ActionForm>
      <span className="zeit">{item.time}</span>
      <span className="titel">
        {item.title}
        {when.length > 0 && <small>{when.join(", ")}</small>}
      </span>
      {own && (
        <details>
          <summary aria-label={`${item.title} ändern`}>Ändern</summary>
          <div className="aendern">
            {!item.routine && (
              <ActionForm action={editTask} className="felder">
                <input type="hidden" name="id" value={item.id} />
                <TaskFields item={item} />
                <Submit>Speichern</Submit>
              </ActionForm>
            )}
            <div className="reihe">
              {!item.routine && item.day !== null && item.day <= now.day && (
                <form action={move}>
                  <input type="hidden" name="id" value={item.id} />
                  <Submit className="knopf leise">Auf morgen</Submit>
                </form>
              )}
              <form action={drop}>
                <input type="hidden" name="id" value={item.id} />
                <Submit className="knopf leise">{item.routine ? "Heute auslassen" : "Streichen"}</Submit>
              </form>
            </div>
          </div>
        </details>
      )}
    </li>
  );
}

export function DoneTask({ item }: { item: PlanItem }) {
  return (
    <li className="aufgabe erledigt">
      <form action={reopen}>
        <input type="hidden" name="id" value={item.id} />
        <Submit className="haken" label={`${item.title} wieder öffnen`}>
          <Check />
        </Submit>
      </form>
      <span className="zeit">{item.time}</span>
      <span className="titel">{item.title}</span>
    </li>
  );
}
