import { Refresh } from "@/components/auffrischen";
import { Home } from "@/components/wohnung";
import { requireLogin } from "@/lib/auth";
import { loadHome } from "@/lib/wohnung";

export const dynamic = "force-dynamic";

/** Die Startseite: Damons Wohnung auf dem ganzen Bildschirm. Hinweise und Widget nennen `aufgabe`, Verweise auch `zimmer`. */
export default async function HomePage({ searchParams }: { searchParams: Promise<{ aufgabe?: string; zimmer?: string }> }) {
  await requireLogin();
  const { aufgabe, zimmer } = await searchParams;
  return (
    <>
      <Home state={await loadHome({ task: aufgabe, room: zimmer })} />
      <Refresh />
    </>
  );
}
