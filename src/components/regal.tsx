"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";

import { addArticles, clearCart, moveArticles, removeArticles } from "@/aktionen";
import { Icon } from "@/components/icon";
import { DaySheet } from "@/components/kalenderblatt";
import { LEAVE_MS, pause, perform } from "@/components/laeuft";
import { Act } from "@/components/tun";
import { Product } from "@/components/ware";
import type { Habit } from "@/lib/gewohnheit";
import type { Article } from "@/lib/haushalt-daten";
import { shelves, wareFor } from "@/lib/ware";
import { sinceDay } from "@/lib/zeit";

const keyOf = (article: Article, index: number) => article.id ?? `${article.name}-${index}`;

/**
 * Die Einkaufsliste als Regal: Antippen legt in den Wagen, das Kreuz nimmt etwas
 * ganz weg. Was nicht von heute ist, trägt ein Kalenderblatt mit dem Tag, an dem
 * es auf die Liste kam.
 */
export function Shelves({ articles, today }: { articles: readonly Article[]; today: string }) {
  return (
    <div className="regal">
      {shelves(articles).map(({ name, tone, articles: items }) => (
        <section key={name} className={`fach ${tone}${items.length < 3 ? " schmal" : ""}`} aria-label={name}>
          <h2>{name}<small>{items.length}</small></h2>
          <ul>{items.map((article, index) => <Item key={keyOf(article, index)} article={article} today={today} />)}</ul>
        </section>
      ))}
    </div>
  );
}

function Item({ article, today }: { article: Article; today: string }) {
  const { id, name, amount, category, since } = article;
  const old = since !== null && since < today;
  const [leaving, setLeaving] = useState<"wagen" | "weg" | null>(null);
  const [pending, start] = useTransition();
  const leave = (how: "wagen" | "weg") => {
    if (!id) return;
    setLeaving(how);
    if (how === "wagen") navigator.vibrate?.(10);
    const shown = pause(LEAVE_MS);
    start(async () => {
      if (!(await perform(() => (how === "wagen" ? moveArticles([id], true) : removeArticles([id]))))) setLeaving(null);
      await shown;
    });
  };
  return (
    <li className={leaving ?? undefined}>
      <button type="button" className="ding" disabled={pending || !id} onClick={() => leave("wagen")} aria-label={`${name} in den Wagen legen${old ? `, ${sinceDay(since, today)} auf der Liste` : ""}`}>
        {old && <DaySheet day={since} today={today} size="mini" />}
        <Product ware={wareFor(name, category)} />
        <span className="schild">{name}{amount && <small>{amount}</small>}</span>
      </button>
      {id && (
        <button type="button" className="entfernen" disabled={pending} onClick={() => leave("weg")} aria-label={`${name} entfernen`}>
          <Icon name="zu" size={15} />
        </button>
      )}
    </li>
  );
}

/** Der Wagen: was schon drin liegt, mit dem Weg zurück ins Regal. */
export function Cart({ articles }: { articles: readonly Article[] }) {
  if (articles.length === 0) return null;
  return (
    <section className="wagen">
      <h2><Icon name="wagen" /> Im Wagen</h2>
      <ul>
        {articles.map((article, index) => (
          <li key={keyOf(article, index)}>
            <Act action={moveArticles.bind(null, [article.id ?? ""], false)} className="drin" label={`${article.name} zurück ins Regal`}>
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

/** Ein einzelnes Brett für die Startseite; das ganze Regal liegt dahinter. */
export function MiniShelf({ articles, cart }: { articles: readonly Article[]; cart: number }) {
  const shown = shelves(articles).flatMap(({ articles: items }) => items).slice(0, 6);
  return (
    <Link href="/einkauf" className="brettchen">
      <span className="kopf">
        <strong>Einkauf</strong>
        <small>
          {articles.length === 0 ? "Nichts auf der Liste" : `${articles.length} ${articles.length === 1 ? "Sache" : "Sachen"}`}
          {cart > 0 && `, ${cart} im Wagen`}
        </small>
        <Icon name="weiter" size={18} />
      </span>
      {shown.length > 0 && (
        <span className="brett" aria-hidden="true">
          {shown.map((article, index) => <Product key={keyOf(article, index)} ware={wareFor(article.name, article.category)} size={46} />)}
        </span>
      )}
    </Link>
  );
}
