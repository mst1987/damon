import { Refresh } from "@/components/auffrischen";
import { Home } from "@/components/wohnung";
import { loadWork } from "@/lib/arbeit";
import { requireLogin } from "@/lib/auth";
import { loadHome } from "@/lib/wohnung";

export const dynamic = "force-dynamic";

/** Die Startseite: Damons Wohnung auf dem ganzen Bildschirm. Hinweise und Widget nennen `aufgabe`, Verweise auch `zimmer`. `ort=laden` führt in den Laden, und von dort zurück in die Küche. */
export default async function HomePage({ searchParams }: { searchParams: Promise<{ aufgabe?: string; zimmer?: string; ort?: string }> }) {
  await requireLogin();
  const { aufgabe, zimmer, ort } = await searchParams;
  return (
    <>
      <Home state={await loadHome({ task: aufgabe, room: ort === "laden" ? "kueche" : zimmer })} work={loadWork()} />
      <Refresh />
    </>
  );
}
