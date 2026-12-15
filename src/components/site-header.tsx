"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Menu, X } from "lucide-react";

const links = [
  { href: "/#invitation", label: "The Invitation", index: "01" },
  { href: "/#ofugaga", label: "OFUGAGA", index: "02" },
  { href: "/#night", label: "The Night", index: "03" },
  { href: "/#archive", label: "The Archive", index: "04" },
];

export function SiteHeader({
  signedIn,
  isAdmin,
  eventLabel,
}: {
  signedIn: boolean;
  isAdmin: boolean;
  eventLabel: string;
}) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const onHome = pathname === "/";
  const solid = !onHome || scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
          solid
            ? "border-b border-white/10 bg-ink/85 backdrop-blur-md"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="page-shell flex h-[76px] items-center justify-between gap-6">
          <Link href="/" aria-label="ART FIESTA AT 10 home" className="group flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center border border-blood/60 bg-blood/10">
              <span className="font-display text-xl leading-none text-blood transition-colors group-hover:text-bone">
                X
              </span>
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display text-[19px] tracking-[0.015em] text-bone">
                ART FIESTA
              </span>
              <span className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.34em] text-ash">
                At Ten · Tenth edition
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-8 lg:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group relative font-mono text-[10px] uppercase tracking-[0.18em] text-bone/70 transition-colors hover:text-bone"
              >
                <span className="mr-1.5 text-blood/0 transition-colors group-hover:text-blood">
                  {link.index}
                </span>
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              href={isAdmin ? "/admin" : signedIn ? "/account" : "/login"}
              className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-bone/70 transition-colors hover:text-bone sm:flex"
            >
              {isAdmin ? "Admin" : signedIn ? "Account" : "Sign in"}
            </Link>
            <Link href="/#tickets" className="btn-primary hidden !px-5 !py-3 sm:inline-flex">
              Tickets
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-expanded={open}
              className="flex h-10 w-10 items-center justify-center border border-white/15 text-bone transition-colors hover:border-blood lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-ink"
          >
            <div className="page-shell flex h-[76px] shrink-0 items-center justify-between border-b border-white/10">
              <span className="font-display text-[19px] tracking-[0.015em] text-bone">ART FIESTA</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="flex h-10 w-10 items-center justify-center border border-white/15 text-bone"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div className="page-shell flex flex-1 flex-col justify-between py-10">
              <nav aria-label="Mobile" className="flex flex-col">
                {links.map((link, i) => (
                  <motion.div
                    key={link.href}
                    initial={reduce ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 + i * 0.06, duration: 0.5 }}
                    className="border-b border-white/10"
                  >
                    <Link
                      href={link.href}
                      onClick={() => setOpen(false)}
                      className="flex items-baseline justify-between gap-4 py-5"
                    >
                      <span className="font-display text-[clamp(2.2rem,8vw,3.5rem)] leading-none text-bone">
                        {link.label}
                      </span>
                      <span className="font-mono text-[10px] tracking-[0.2em] text-blood">{link.index}</span>
                    </Link>
                  </motion.div>
                ))}
              </nav>

              <div className="mt-10 space-y-6">
                <div className="flex flex-wrap gap-3">
                  <Link href="/#tickets" onClick={() => setOpen(false)} className="btn-primary flex-1">
                    Buy tickets <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                  <Link
                    href={isAdmin ? "/admin" : signedIn ? "/account" : "/login"}
                    onClick={() => setOpen(false)}
                    className="btn-ghost flex-1"
                  >
                    {isAdmin ? "Admin" : signedIn ? "My account" : "Sign in"}
                  </Link>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-5 font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
                  <span>{eventLabel}</span>
                  <span className="text-blood">X / Tenth edition</span>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
