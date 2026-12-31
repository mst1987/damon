import { Refresh } from "@/components/auffrischen";
import { Logo, Wordmark } from "@/components/logo";
import { Nav } from "@/components/nav";
import { requireLogin } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireLogin();
  return (
    <div className="app">
      <nav aria-label="Hauptmenü">
        <div className="marke">
          <Logo />
          <Wordmark />
        </div>
        <Nav />
      </nav>
      <main>{children}</main>
      <Refresh />
    </div>
  );
}
