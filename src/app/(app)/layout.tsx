import { TaskSheet } from "@/components/aufgabenblatt";
import { Refresh } from "@/components/auffrischen";
import { Paints } from "@/components/farben";
import { Notices } from "@/components/meldungen";
import { Nav } from "@/components/nav";
import { requireLogin } from "@/lib/auth";
import { nowLocal } from "@/lib/zeit";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireLogin();
  return (
    <div className="app">
      <Paints />
      <Nav />
      <main>{children}</main>
      <TaskSheet now={nowLocal()} />
      <Notices />
      <Refresh />
    </div>
  );
}
