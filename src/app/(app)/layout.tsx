import type { Metadata } from "next";

import { TaskSheet } from "@/components/aufgabenblatt";
import { Refresh } from "@/components/auffrischen";
import { Paints } from "@/components/farben";
import { FigureChoice } from "@/components/haut";
import { Notices } from "@/components/meldungen";
import { Nav } from "@/components/nav";
import { requireLogin } from "@/lib/auth";
import { currentFigure, iconsOf } from "@/lib/figur";
import { nowLocal } from "@/lib/zeit";

export const generateMetadata = (): Metadata => ({ icons: iconsOf(currentFigure()) });

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireLogin();
  const figure = currentFigure();
  return (
    <FigureChoice figure={figure}>
      <div className="app" data-figur={figure}>
        <Paints />
        <Nav />
        <main>{children}</main>
        <TaskSheet now={nowLocal()} />
        <Notices />
        <Refresh />
      </div>
    </FigureChoice>
  );
}
