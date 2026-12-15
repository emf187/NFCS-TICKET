"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/account", label: "Overview" },
  { href: "/account/tickets", label: "My passes" },
  { href: "/account/profile", label: "Profile" },
];

export function AccountNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Account" className="flex flex-wrap items-center gap-1 border-b border-white/10 pb-4">
      {tabs.map((tab) => {
        const active =
          tab.href === "/account" ? pathname === "/account" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`px-3.5 py-2 font-mono text-[9px] uppercase tracking-[0.18em] transition-colors ${
              active ? "bg-bone text-ink" : "text-ash hover:bg-white/5 hover:text-bone"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
      {isAdmin ? (
        <Link
          href="/admin"
          className="ml-auto inline-flex items-center gap-2 px-3.5 py-2 font-mono text-[9px] uppercase tracking-[0.18em] text-blood transition-colors hover:text-bone"
        >
          Admin console →
        </Link>
      ) : null}
    </nav>
  );
}
