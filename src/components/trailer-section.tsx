"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Play, X } from "lucide-react";
import { AccentTitle } from "@/components/accent-title";
import { Reveal } from "@/components/reveal";
import type { SiteContent } from "@/lib/types";

export function TrailerSection({ content }: { content: SiteContent["trailer"] }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const canPlay = Boolean(content.videoUrl);

  return (
    <section id="trailer" className="relative overflow-hidden border-b border-white/10 bg-ink py-20 sm:py-28 lg:py-32">
      <div className="page-shell">
        <div className="grid gap-8 border-b border-white/15 pb-10 lg:grid-cols-12 lg:items-end">
          <Reveal className="lg:col-span-7">
            <p className="eyebrow text-blood">{content.eyebrow}</p>
            <AccentTitle
              title={content.title}
              accent="LOOK."
              className="display mt-5 text-[clamp(2.9rem,7vw,6.2rem)] text-bone"
            />
          </Reveal>
          <Reveal className="lg:col-span-5 lg:pb-2" delay={0.08}>
            <p className="max-w-md text-[15px] leading-[1.85] text-bone/60">{content.description}</p>
          </Reveal>
        </div>

        <Reveal className="mt-10" y={36}>
          <button
            type="button"
            onClick={() => canPlay && setOpen(true)}
            disabled={!canPlay}
            aria-label={canPlay ? "Play the official first look" : "Trailer coming soon"}
            className="group relative block w-full overflow-hidden border border-white/15 text-left disabled:cursor-default"
          >
            <div className="relative aspect-[16/9] w-full">
              <Image
                src={content.posterUrl}
                alt="The first look at ART FIESTA AT 10"
                fill
                sizes="100vw"
                className="object-cover transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-ink/45 transition-colors duration-500 group-hover:bg-ink/30" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-ink/25" />
            </div>

            <div className="absolute left-5 top-5 flex items-center gap-3 sm:left-8 sm:top-8">
              <span className={`h-2 w-2 rounded-full ${canPlay ? "bg-blood" : "bg-ash"} animate-[breathe_2.8s_ease-in-out_infinite]`} aria-hidden />
              <span className="font-mono text-[9px] uppercase tracking-[0.24em] text-bone/80">
                {canPlay ? "Official first look" : "First look coming soon"}
              </span>
            </div>
            <div className="absolute right-5 top-5 hidden font-mono text-[9px] uppercase tracking-[0.2em] text-bone/60 sm:right-8 sm:top-8 sm:block">
              {content.duration} · NFCS Art Group
            </div>

            <div className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full border border-bone/40 bg-ink/20 backdrop-blur-sm transition-all duration-500 group-hover:border-blood group-hover:bg-blood sm:h-24 sm:w-24">
                <Play className="ml-1 h-6 w-6 fill-bone text-bone sm:h-7 sm:w-7" aria-hidden />
              </span>
            </div>

            <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4 sm:inset-x-8 sm:bottom-8">
              <p className="max-w-xs font-serif text-xl italic leading-tight text-bone/80 sm:text-2xl">
                The room. The sound. The story.
              </p>
              <p className="hidden font-mono text-[9px] uppercase tracking-[0.22em] text-bone/60 sm:block">
                {canPlay ? "Press play" : "Upload in admin"}
              </p>
            </div>
          </button>
        </Reveal>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Official first look video"
            className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/97 p-4 sm:p-8"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <div
              className="relative w-full max-w-6xl border border-white/15 bg-black"
              onClick={(event) => event.stopPropagation()}
            >
              <video
                src={content.videoUrl}
                poster={content.posterUrl}
                controls
                autoPlay
                playsInline
                className="aspect-video w-full bg-black"
              >
                Your browser does not support the video element.
              </video>
              <div className="flex items-center justify-between gap-4 border-t border-white/10 bg-ink px-4 py-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-ash">
                  ART FIESTA AT 10 · Official first look
                </p>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-9 items-center gap-2 border border-white/15 px-3 font-mono text-[9px] uppercase tracking-[0.18em] text-bone transition-colors hover:border-blood"
                >
                  Close <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
