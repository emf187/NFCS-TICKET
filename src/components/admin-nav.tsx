"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCog,
  FileText,
  LayoutDashboard,
  QrCode,
  ScanLine,
  Settings,
  Ticket,
  UserCheck,
  Users,
} from "lucide-react";

const adminLinks = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Orders", icon: Users },
  { href: "/admin/claims", label: "Payment claims", icon: QrCode },
  { href: "/admin/tickets", label: "Categories", icon: Ticket },
  { href: "/admin/content", label: "Site content", icon: FileText },
  { href: "/admin/ushers", label: "Ushers", icon: UserCheck },
  { href: "/admin/settings", label: "Settings", icon: Settings },
  { href: "/scan", label: "Door scanner", icon: ScanLine },
];

const staffLinks = [{ href: "/scan", label: "Door scanner", icon: ScanLine, exact: true }];

export function AdminNav({ role }: { role?: string | null }) {
  const pathname = usePathname();
  const links = role === "staff" ? staffLinks : adminLinks;

  return (
    <nav
      aria-label="Admin"
      className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-white/10"
    >
      {links.map((link) => {
        const active = link.exact
          ? pathname === link.href
          : pathname === link.href || pathname.startsWith(`${link.href}/`);
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 font-mono text-[9px] uppercase tracking-[0.16em] transition-colors ${
              active
                ? "border-blood text-bone"
                : "border-transparent text-ash hover:text-bone"
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {link.label}
          </Link>
        );
      })}
      <span className="ml-auto hidden shrink-0 items-center gap-2 px-3 font-mono text-[8px] uppercase tracking-[0.16em] text-ash sm:flex">
        <CalendarCog className="h-3.5 w-3.5 text-blood" aria-hidden />
        Tenth edition
      </span>
    </nav>
  );
}
