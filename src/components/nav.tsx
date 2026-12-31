"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon, type IconName } from "@/components/icon";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Heute", icon: "heute" },
  { href: "/chat", label: "Chat", icon: "chat" },
  { href: "/abend", label: "Abend", icon: "abend" },
  { href: "/routinen", label: "Routinen", icon: "routinen" },
  { href: "/verbindungen", label: "Mehr", icon: "mehr" },
];

export function Nav() {
  const path = usePathname();
  const active = ITEMS.findIndex((item) => item.href === path);
  return (
    <ul style={{ "--aktiv": Math.max(active, 0) } as React.CSSProperties}>
      {ITEMS.map(({ href, label, icon }) => (
        <li key={href}>
          <Link href={href} aria-current={path === href ? "page" : undefined}>
            <Icon name={icon} />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
