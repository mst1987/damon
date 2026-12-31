import { Refresh } from "@/components/auffrischen";
import { NewTask } from "@/components/neu";
import { Logo, Wordmark } from "@/components/logo";
import { Nav } from "@/components/nav";
import { requireLogin } from "@/lib/auth";
import { addDays, nowLocal } from "@/lib/zeit";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireLogin();
  const { day } = nowLocal();
  return (
    <div className="app">
      <nav aria-label="Hauptmenü">
        <div className="marke">
          <Logo />
          <Wordmark />
        </div>
        <Nav />
      </nav>
      <NewTask today={day} tomorrow={addDays(day, 1)} />
      <main>{children}</main>
      <Refresh />
    </div>
  );
}
