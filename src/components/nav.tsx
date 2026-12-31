"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Heute" },
  { href: "/chat", label: "Chat" },
  { href: "/abend", label: "Abschluss" },
  { href: "/routinen", label: "Routinen" },
  { href: "/verbindungen", label: "Mehr" },
];

export function Nav() {
  const path = usePathname();
  return (
    <ul>
      {ITEMS.map(({ href, label }) => (
        <li key={href}>
          <Link href={href} aria-current={path === href ? "page" : undefined}>
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
