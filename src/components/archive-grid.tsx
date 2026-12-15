"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import type { ArchiveItem } from "@/lib/types";

const RATIOS = [
  "aspect-[4/5]",
  "aspect-square",
  "aspect-[3/4]",
  "aspect-[4/3]",
  "aspect-[3/4]",
  "aspect-square",
];

export function ArchiveGrid({ items }: { items: ArchiveItem[] }) {
  const [active, setActive] = useState<number | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (active === null) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
      if (event.key === "ArrowRight") setActive((current) => (current === null ? null : (current + 1) % items.length));
      if (event.key === "ArrowLeft") setActive((current) => (current === null ? null : (current - 1 + items.length) % items.length));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [active, items.length]);

  if (!items.length) {
    return (
      <div className="relative mt-12 overflow-hidden border border-white/10 bg-coal/40">
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className="display text-[38vw] leading-none text-transparent [-webkit-text-stroke:1px_rgba(245,241,241,0.05)]">
            X
          </span>
        </div>
        <div className="relative grid gap-10 p-7 sm:p-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/10 pb-5 font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
              <span className="text-blood">Archive</span>
              <span>Ten editions</span>
              <span className="ml-auto">Assembly in progress</span>
            </div>
            <div className="mt-6 grid grid-cols-5 gap-3 sm:grid-cols-10">
              {Array.from({ length: 10 }).map((_, index) => (
                <span
                  key={index}
                  className="display text-[clamp(1.4rem,3.5vw,2.6rem)] text-transparent [-webkit-text-stroke:1px_rgba(245,241,241,0.16)]"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
              ))}
            </div>
            <p className="mt-7 max-w-xl text-[15px] leading-[1.8] text-bone/55">
              The retrospective is being assembled. Photographs, posters and moments from ten
              editions will appear here as the archive is prepared.
            </p>
          </div>
          <div className="lg:col-span-5 lg:pl-8">
            <p className="font-serif text-2xl italic leading-snug text-bone/70">
              “A decade leaves a mark. We are gathering the evidence.”
            </p>
            <div className="mt-5 h-px w-16 bg-blood" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mt-12 columns-2 gap-4 md:columns-3 md:gap-5">
        {items.map((item, index) => (
          <div key={item.id} className="mb-4 break-inside-avoid md:mb-5">
            <button
              type="button"
              onClick={() => setActive(index)}
              className="group block w-full text-left"
              aria-label={`View ${item.title} from ${item.year}`}
            >
              <div className={`relative overflow-hidden bg-coal ${RATIOS[index % RATIOS.length]}`}>
                <Image
                  src={item.imageUrl}
                  alt={item.caption || item.title}
                  fill
                  sizes="(max-width: 768px) 50vw, 33vw"
                  className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/5 to-transparent opacity-70 transition-opacity duration-500 group-hover:opacity-95" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                  <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-blood">{item.year}</p>
                  <p className="mt-1 font-display text-lg leading-tight text-bone sm:text-xl">{item.title}</p>
                  {item.caption ? (
                    <p className="mt-1.5 line-clamp-2 max-w-sm text-[11px] leading-relaxed text-bone/60">
                      {item.caption}
                    </p>
                  ) : null}
                </div>
              </div>
            </button>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {active !== null && items[active] ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${items[active].title}, ${items[active].year}`}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/96 p-4 sm:p-8"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActive(null)}
          >
            <div
              className="relative grid max-h-[92svh] w-full max-w-6xl overflow-y-auto border border-white/15 bg-coal lg:grid-cols-12"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="relative bg-ink lg:col-span-8">
                <Image
                  src={items[active].imageUrl}
                  alt={items[active].caption || items[active].title}
                  width={1600}
                  height={1200}
                  className="max-h-[70svh] w-full object-contain"
                />
              </div>
              <div className="flex flex-col justify-between p-6 lg:col-span-4 lg:p-8">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
                    {items[active].year} · Archive
                  </p>
                  <h3 className="display mt-4 text-3xl leading-none text-bone">{items[active].title}</h3>
                  {items[active].caption ? (
                    <p className="mt-5 text-sm leading-[1.8] text-bone/60">{items[active].caption}</p>
                  ) : null}
                </div>
                <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActive((current) => (current === null ? null : (current - 1 + items.length) % items.length))}
                      aria-label="Previous image"
                      className="flex h-10 w-10 items-center justify-center border border-white/15 text-bone transition-colors hover:border-blood"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActive((current) => (current === null ? null : (current + 1) % items.length))}
                      aria-label="Next image"
                      className="flex h-10 w-10 items-center justify-center border border-white/15 text-bone transition-colors hover:border-blood"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
                    {String(active + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActive(null)}
                    aria-label="Close archive viewer"
                    className="flex h-10 w-10 items-center justify-center border border-white/15 text-bone transition-colors hover:border-blood"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
