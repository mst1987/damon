"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";

import { addArticles, clearCart, moveArticles, removeArticles } from "@/aktionen";
import { Icon } from "@/components/icon";
import { LEAVE_MS, pause, perform } from "@/components/laeuft";
import { Act } from "@/components/tun";
import { Product } from "@/components/ware";
import { Tile } from "@/components/zeichen";
import type { Habit } from "@/lib/gewohnheit";
import type { Article } from "@/lib/haushalt-daten";
import { shelves, wareFor } from "@/lib/ware";
import { ageOf, daysAgo, enumerateShort, sinceDay } from "@/lib/zeit";

const keyOf = (article: Article, index: number) => article.id ?? `${article.name}-${index}`;
const count = (articles: readonly Article[]) => `${articles.length} ${articles.length === 1 ? "Sache" : "Sachen"}`;

/** Seit wann etwas auf der Liste steht, kurz genug für eine Kachel: „seit Mi“, „seit 9. Dez“. */
const since = (day: string, today: string) =>
  `seit ${new Intl.DateTimeFormat("de-DE", { ...(daysAgo(day, today) < 7 ? { weekday: "short" } : { day: "numeric", month: "short" }), timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(/\.$/, "")}`;

/**
 * Die Einkaufsliste als Kacheln, sortiert wie der Weg durch den Laden. Antippen
 * legt in den Wagen. Unter „Bearbeiten“ nimmt dasselbe Antippen etwas ganz weg.
 */
export function Goods({ articles, today }: { articles: readonly Article[]; today: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className={editing ? "waren bearbeiten" : "waren"}>
      <header>
        <p>{editing ? "Was soll weg?" : count(articles)}</p>
        {articles.some(({ id }) => id) && (
          <button type="button" className="textknopf" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Fertig" : "Bearbeiten"}</button>
        )}
      </header>
      {shelves(articles).map(({ name, tone, articles: items }) => (
        <section key={name} className={`sorte ${tone}`} style={{ "--breit": Math.min(items.length, 3) } as React.CSSProperties}>
          <h2>{name}</h2>
          <ul>{items.map((article, index) => <Item key={keyOf(article, index)} article={article} today={today} editing={editing} />)}</ul>
        </section>
      ))}
    </div>
  );
}

function Item({ article, today, editing }: { article: Article; today: string; editing: boolean }) {
  const { id, name, amount, category } = article;
  const old = article.since !== null && article.since < today ? article.since : null;
  const [leaving, setLeaving] = useState<"wagen" | "weg" | null>(null);
  const [pending, start] = useTransition();
  const leave = () => {
    if (!id) return;
    const how = editing ? "weg" : "wagen";
    setLeaving(how);
    navigator.vibrate?.(10);
    const shown = pause(LEAVE_MS);
    start(async () => {
      if (!(await perform(() => (how === "wagen" ? moveArticles([id], true) : removeArticles([id]))))) setLeaving(null);
      await shown;
    });
  };
  return (
    <li className={leaving ?? undefined}>
      <button
        type="button"
        className="ding"
        disabled={pending || !id}
        onClick={leave}
        aria-label={`${[amount, name].filter(Boolean).join(" ")}${old ? `, ${sinceDay(old, today)} auf der Liste` : ""}, ${editing ? "entfernen" : "in den Wagen legen"}`}
      >
        {editing ? <span className="entfernen"><Icon name="zu" size={16} /></span> : amount && <span className="menge">{amount}</span>}
        <Product ware={wareFor(name, category)} />
        <span className="schild">{name}{old && <small data-alter={ageOf(old, today)}>{since(old, today)}</small>}</span>
      </button>
    </li>
  );
}

/** Der Wagen: was schon drin liegt. Antippen legt es zurück auf die Liste. */
export function Cart({ articles }: { articles: readonly Article[] }) {
  if (articles.length === 0) return null;
  return (
    <section className="wagen">
      <h2><Icon name="wagen" /> Im Wagen</h2>
      <ul>
        {articles.map((article, index) => (
          <li key={keyOf(article, index)}>
            <Act action={moveArticles.bind(null, [article.id ?? ""], false)} className="drin" label={`${article.name} zurück auf die Liste`}>
              <Product ware={wareFor(article.name, article.category)} size={34} />
              <span>{article.name}</span>
              <Icon name="zurueck" size={16} />
            </Act>
          </li>
        ))}
      </ul>
      <Act action={clearCart} className="knopf hell" celebrate>Eingekauft</Act>
    </section>
  );
}

/** Das Feld für Neues. Es versteht mehrere Artikel auf einmal, auch mit Mengen. */
export function AddArticles({ usual }: { usual: readonly Habit[] }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="dazu">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return field.current?.focus();
          start(async () => {
            if (await perform(() => addArticles(text))) setText("");
            field.current?.focus();
          });
        }}
      >
        <input
          ref={field}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Was fehlt?"
          placeholder="Milch, Brot, 6 Eier"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={500}
        />
        <button className="rund" disabled={pending} aria-label="Auf die Liste setzen"><Icon name="plus" /></button>
      </form>
      {usual.length > 0 && (
        <ul className="gewohnt" aria-label="Kaufst du sonst">
          {usual.slice(0, 10).map(({ name, amount }) => (
            <li key={name}>
              <Act action={addArticles.bind(null, amount ? `${amount} ${name}` : name)} className="vorrat" label={`${name} auf die Liste`}>
                <Product ware={wareFor(name)} size={28} />
                {name}
              </Act>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Was der Haushalt sonst noch weiss: was fehlt und was es zu essen gibt. */
export function AtHome({ shopping, cart, meals }: { shopping: readonly Article[]; cart: number; meals?: { today: string | null; tomorrow?: string } }) {
  const goods = shelves(shopping).flatMap(({ articles }) => articles);
  return (
    <ul className="zuhause">
      <li>
        <Link href="/einkauf" className="eintrag">
          <Tile title="Einkauf" />
          <span className="titel">
            {goods.length > 0 ? `${count(goods)} einkaufen` : "Nichts einzukaufen"}
            {(goods.length > 0 || cart > 0) && <small>{[enumerateShort(goods.map(({ name }) => name)), cart > 0 && `${cart} schon im Wagen`].filter(Boolean).join(", ")}</small>}
          </span>
          <Icon name="weiter" size={18} />
        </Link>
      </li>
      {meals && (meals.today || meals.tomorrow) && (
        <li>
          <span className="eintrag">
            <Tile title="Essen" />
            <span className="titel">
              {meals.today ?? "Heute kein Essen geplant"}
              <small>{[meals.today && "Gibt es heute", meals.tomorrow && `morgen ${meals.tomorrow}`].filter(Boolean).join(", ").replace(/^./, (letter) => letter.toUpperCase())}</small>
            </span>
          </span>
        </li>
      )}
    </ul>
  );
}
