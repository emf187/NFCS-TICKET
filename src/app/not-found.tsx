import Link from "next/link";
import { ArrowUpRight, Ticket } from "lucide-react";
import { BrandLockup } from "@/components/brand-lockup";

export default function NotFound() {
  return (
    <main className="relative flex min-h-[100svh] flex-col overflow-hidden bg-ink">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage: "url(/media/og.jpg)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "saturate(0.4)",
        }}
        aria-hidden
      />
      <div className="absolute inset-0 bg-gradient-to-b from-ink via-ink/85 to-ink" aria-hidden />

      <header className="page-shell relative z-10 flex h-[76px] items-center border-b border-white/10">
        <Link href="/" aria-label="ART FIESTA AT 10 home" className="group flex items-center gap-3">
          <BrandLockup priority />
        </Link>
      </header>

      <section className="page-shell relative z-10 flex flex-1 flex-col justify-center py-20">
        <p className="font-mono text-[9px] uppercase tracking-[0.26em] text-blood">
          Error 404 · Off the programme
        </p>
        <h1 className="display mt-5 text-[clamp(3.2rem,11vw,9rem)] leading-[0.86] text-bone">
          LOST IN THE{" "}
          <span className="font-serif font-normal italic tracking-[-0.01em] text-blood">dark.</span>
        </h1>
        <p className="mt-6 max-w-md text-sm leading-relaxed text-bone/55">
          This page is not part of the performance. The stage is still waiting for you.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="btn-primary">
            Back to the site <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          <Link href="/#tickets" className="btn-ghost">
            <Ticket className="h-3.5 w-3.5" aria-hidden /> Claim your ticket
          </Link>
        </div>
      </section>

      <footer className="page-shell relative z-10 flex flex-col gap-2 border-t border-white/10 py-5 font-mono text-[8px] uppercase tracking-[0.16em] text-ash sm:flex-row sm:items-center sm:justify-between">
        <span>ART FIESTA AT 10 · NFCS Art Group</span>
        <span className="text-blood">
          <span className="brand-x">X</span> / Tenth edition
        </span>
      </footer>
    </main>
  );
}
