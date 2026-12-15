import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, LogOut } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { AdminNav } from "@/components/admin-nav";
import { getAuthSession } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Control room",
  robots: { index: false, follow: false, nocache: true },
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getAuthSession().catch(() => null);

  return (
    <div className="min-h-[100svh] bg-ink">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/95 backdrop-blur">
        <div className="page-shell flex h-16 items-center justify-between gap-4">
          <Link href="/admin" className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center border border-blood/60 bg-blood/10 font-display text-lg text-blood">
              X
            </span>
            <span className="leading-none">
              <span className="block font-display text-[17px] tracking-[0.02em] text-bone">
                ART FIESTA
              </span>
              <span className="mt-1 block font-mono text-[7px] uppercase tracking-[0.3em] text-ash">
                Control room · Tenth edition
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {session ? (
              <span className="hidden text-right sm:block">
                <span className="block text-[11px] text-bone/80">
                  {session.profile.full_name || session.profile.email}
                </span>
                <span className="block font-mono text-[7px] uppercase tracking-[0.2em] text-blood">
                  {session.profile.role}
                </span>
              </span>
            ) : null}
            <Link
              href="/"
              target="_blank"
              className="flex h-9 items-center gap-2 border border-white/15 px-3 font-mono text-[8px] uppercase tracking-[0.16em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">View site</span>
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center border border-white/15 text-bone/70 transition-colors hover:border-blood hover:text-bone"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden />
              </button>
            </form>
          </div>
        </div>
        <div className="page-shell">
          <AdminNav />
        </div>
      </header>

      <main className="page-shell py-8 sm:py-10">{children}</main>

      <footer className="page-shell flex flex-col gap-2 border-t border-white/10 py-5 font-mono text-[8px] uppercase tracking-[0.16em] text-ash sm:flex-row sm:items-center sm:justify-between">
        <span>ART FIESTA AT 10 · Ticketing control room</span>
        <span className="text-blood">All actions are audited</span>
      </footer>
    </div>
  );
}
