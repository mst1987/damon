"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { NewTask } from "@/components/aufgabenblatt";
import { Icon, type IconName } from "@/components/icon";
import { useActivity } from "@/components/laeuft";
import { Logo, Wordmark } from "@/components/logo";

/** In der Mitte sitzt Damon selbst; sein Kopf ist der Weg ins Gespräch. */
const ITEMS: { href: string; label: string; icon: IconName | null; wide?: boolean }[] = [
  { href: "/", label: "Heute", icon: "heute" },
  { href: "/einkauf", label: "Einkauf", icon: "regal" },
  { href: "/chat", label: "Damon", icon: null },
  { href: "/routinen", label: "Routinen", icon: "routinen" },
  // Am Handy führt der Mond auf der Startseite dorthin, fünf Plätze sind genug.
  { href: "/abend", label: "Feierabend", icon: "abend", wide: true },
  { href: "/verbindungen", label: "Mehr", icon: "mehr" },
];

export function Nav() {
  const path = usePathname();
  const busy = useActivity() === "arbeitet";
  return (
    <nav className="wege" aria-label="Hauptmenü">
      <Link href="/" className="marke" aria-label="Damon, zur Startseite"><Logo size={34} /><Wordmark /></Link>
      <ul>
        {ITEMS.map(({ href, label, icon, wide }) => (
          <li key={href} className={icon === null ? "mitte" : wide ? "nur-breit" : undefined}>
            <Link href={href} aria-current={path === href ? "page" : undefined}>
              {icon === null ? <span className={busy ? "kopf denkt" : "kopf"}><Logo size={39} /></span> : <Icon name={icon} size={23} />}
              <span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <NewTask className="knopf neu-breit"><Icon name="plus" size={20} /> Neue Aufgabe</NewTask>
    </nav>
  );
}
