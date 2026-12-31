import type { Metadata } from "next";

import { AddArticles, Cart, Shelves } from "@/components/regal";
import { Product } from "@/components/ware";
import { requireLogin } from "@/lib/auth";
import { loadToday } from "@/lib/heute";

export const metadata: Metadata = { title: "Einkauf" };
export const dynamic = "force-dynamic";

export default async function ShoppingPage() {
  await requireLogin();
  const { household, now, usual } = await loadToday();
  if (household.status !== "da") {
    return (
      <div className="seite">
        <header className="seitenkopf"><h1>Einkauf</h1></header>
        <p className="stoerung">
          {household.status === "aus" ? "Die Einkaufsliste kommt aus dem Haushaltshilfer, und der ist noch nicht verbunden." : `Die Einkaufsliste fehlt gerade. ${household.reason}`}
        </p>
      </div>
    );
  }

  const { shopping, cart } = household.data;
  const fixed = shopping.some(({ id }) => id === null);
  return (
    <div className="seite einkauf">
      <header className="seitenkopf">
        <h1>Einkauf</h1>
        <p>{shopping.length === 0 ? "Alles da" : `Noch ${shopping.length} ${shopping.length === 1 ? "Sache" : "Sachen"}`}</p>
      </header>
      <AddArticles usual={usual} />
      {fixed && <p className="stoerung">Abhaken und Entfernen geht, sobald der Haushaltshilfer auf dem neuen Stand ist.</p>}
      {shopping.length > 0 ? (
        <Shelves articles={shopping} today={now.day} />
      ) : (
        <div className="leeres-regal">
          <span aria-hidden="true"><Product ware="tasche" size={84} /></span>
          <p>{cart.length > 0 ? "Alles im Wagen. Ab zur Kasse!" : "Das Regal ist leer. Was fehlt zu Hause?"}</p>
        </div>
      )}
      <Cart articles={cart} />
    </div>
  );
}
