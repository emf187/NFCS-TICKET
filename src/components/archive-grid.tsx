"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, ChevronDown, Film, Play, X } from "lucide-react";
import type { ArchiveItem } from "@/lib/types";

const RATIOS = [
  "aspect-[4/5]",
  "aspect-square",
  "aspect-[3/4]",
  "aspect-[4/3]",
  "aspect-[3/4]",
  "aspect-square",
];

const INITIAL_VISIBLE = 30;
const PAGE_SIZE = 30;

function collectionOf(item: ArchiveItem) {
  return item.collection?.trim() || item.year;
}

function aspectOf(item: ArchiveItem) {
  if (item.width && item.height) return `${item.width} / ${item.height}`;
  return undefined;
}

export function ArchiveGrid({ items }: { items: ArchiveItem[] }) {
  const [collection, setCollection] = useState("all");
  const [limit, setLimit] = useState(INITIAL_VISIBLE);
  const [active, setActive] = useState<number | null>(null);
  const reduce = useReducedMotion();

  const filters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const key = collectionOf(item);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [{ label: "all", name: "All", count: items.length }, ...Array.from(counts, ([label, count]) => ({ label, name: label, count }))];
  }, [items]);

  const filtered = useMemo(
    () => (collection === "all" ? items : items.filter((item) => collectionOf(item) === collection)),
    [collection, items],
  );
  const shown = filtered.slice(0, limit);
  const indexed = shown.map((item, index) => ({ item, index }));
  const photos = indexed.filter(({ item }) => !item.videoUrl);
  const films = indexed.filter(({ item }) => Boolean(item.videoUrl));

  useEffect(() => {
    if (active === null) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActive(null);
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && ["VIDEO", "INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "ArrowRight") {
        setActive((current) => (current === null ? null : (current + 1) % filtered.length));
      }
      if (event.key === "ArrowLeft") {
        setActive((current) => (current === null ? null : (current - 1 + filtered.length) % filtered.length));
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [active, filtered.length]);

  function chooseCollection(value: string) {
    setCollection(value);
    setLimit(INITIAL_VISIBLE);
    setActive(null);
  }

  function step(direction: -1 | 1) {
    setActive((current) =>
      current === null ? null : (current + direction + filtered.length) % filtered.length,
    );
  }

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

  const current = active !== null ? filtered[active] : undefined;

  return (
    <>
      <div className="mt-10 flex flex-col gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter archive">
          {filters.map((filter) => {
            const selected = collection === filter.label;
            return (
              <button
                key={filter.label}
                type="button"
                aria-pressed={selected}
                onClick={() => chooseCollection(filter.label)}
                className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap border px-3 py-2 font-mono text-[8px] uppercase tracking-[0.16em] transition-colors ${
                  selected
                    ? "border-blood bg-blood text-bone"
                    : "border-white/12 text-bone/60 hover:border-blood hover:text-bone"
                }`}
              >
                {filter.name}
                <span className={selected ? "text-bone/70" : "text-ash"}>{filter.count}</span>
              </button>
            );
          })}
        </div>
        <p className="shrink-0 whitespace-nowrap font-mono text-[8px] uppercase tracking-[0.2em] text-ash">
          Showing <span className="text-bone">{shown.length}</span> of {filtered.length}
        </p>
      </div>

      {photos.length > 0 ? (
        <div className="mt-6 columns-2 gap-4 md:columns-3 md:gap-5">
          {photos.map(({ item, index }) => {
            const ratio = aspectOf(item);
            return (
              <div key={item.id} className="mb-4 break-inside-avoid md:mb-5">
                <button
                  type="button"
                  onClick={() => setActive(index)}
                  className="group block w-full text-left"
                  aria-label={`View ${item.title} from ${collectionOf(item)}`}
                >
                  <div
                    className={`relative overflow-hidden bg-coal ${ratio ? "" : RATIOS[index % RATIOS.length]}`}
                    style={ratio ? { aspectRatio: ratio } : undefined}
                  >
                    <Image
                      src={item.imageUrl}
                      alt={item.caption || item.title}
                      fill
                      sizes="(max-width: 768px) 50vw, 33vw"
                      className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                    />
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[72%] bg-gradient-to-t from-ink via-ink/80 to-transparent opacity-90 transition-opacity duration-500 group-hover:opacity-100"
                      aria-hidden
                    />
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                      <p className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.2em] text-bone/80">
                        <span className="h-[2px] w-3 shrink-0 bg-blood" aria-hidden />
                        {collectionOf(item)}
                      </p>
                      <p className="mt-1.5 font-display text-lg leading-tight text-bone sm:text-xl">
                        {item.title}
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {films.length > 0 ? (
        <section className={photos.length > 0 ? "mt-12" : "mt-6"} aria-label="Archive films">
          <div className="flex items-center gap-3 border-b border-white/10 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
            <Film className="h-3.5 w-3.5 text-blood" aria-hidden />
            <span className="text-bone/80">Archive films</span>
            <span className="ml-auto">
              {films.length} {films.length === 1 ? "clip" : "clips"}
            </span>
          </div>
          <div className="mt-5 columns-1 gap-4 sm:columns-2 md:gap-5 lg:columns-3">
            {films.map(({ item, index }) => {
              const ratio = aspectOf(item);
              return (
                <div key={item.id} className="mb-4 break-inside-avoid md:mb-5">
                  <button
                    type="button"
                    onClick={() => setActive(index)}
                    className="group block w-full text-left"
                    aria-label={`View ${item.title} (film) from ${collectionOf(item)}`}
                  >
                    <div
                      className="relative max-h-[520px] w-full overflow-hidden bg-coal"
                      style={{ aspectRatio: ratio ?? "16 / 9" }}
                    >
                      <Image
                        src={item.imageUrl}
                        alt={item.caption || item.title}
                        fill
                        loading="eager"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                      />
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[72%] bg-gradient-to-t from-ink via-ink/80 to-transparent opacity-90 transition-opacity duration-500 group-hover:opacity-100"
                        aria-hidden
                      />
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 border border-white/15 bg-ink/75 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-bone/85 backdrop-blur-sm">
                        <Film className="h-3 w-3 text-blood" aria-hidden />
                        {item.videoDuration || "Film"}
                      </span>
                      <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
                        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-bone/40 bg-ink/55 text-bone backdrop-blur-sm transition-transform duration-500 group-hover:scale-105 sm:h-14 sm:w-14">
                          <Play className="h-4 w-4 translate-x-[1px] fill-bone sm:h-5 sm:w-5" />
                        </span>
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                        <p className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.2em] text-bone/80">
                          <span className="h-[2px] w-3 shrink-0 bg-blood" aria-hidden />
                          {collectionOf(item)}
                        </p>
                        <p className="mt-1.5 font-display text-xl leading-tight text-bone sm:text-2xl">
                          {item.title}
                        </p>
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {shown.length < filtered.length ? (
        <div className="mt-8 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setLimit((value) => value + PAGE_SIZE)}
            className="inline-flex items-center gap-2.5 border border-white/20 px-6 py-3.5 font-mono text-[9px] uppercase tracking-[0.18em] text-bone/80 transition-colors hover:border-blood hover:text-bone"
          >
            Show more
            <span className="text-ash">
              {filtered.length - shown.length} remaining
            </span>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      ) : null}

      <AnimatePresence>
        {current ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${current.title}, ${collectionOf(current)}`}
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
              <div className="relative flex items-center justify-center bg-ink lg:col-span-8">
                {current.videoUrl ? (
                  <video
                    key={current.id}
                    src={current.videoUrl}
                    poster={current.imageUrl}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                    className="max-h-[70svh] w-full bg-black object-contain"
                  >
                    Your browser cannot play this film.
                  </video>
                ) : (
                  <Image
                    key={current.id}
                    src={current.imageUrl}
                    alt={current.caption || current.title}
                    width={current.width ?? 1600}
                    height={current.height ?? 1200}
                    sizes="(max-width: 1024px) 100vw, 66vw"
                    quality={85}
                    className="max-h-[70svh] w-full object-contain"
                  />
                )}
              </div>

              <div className="flex flex-col justify-between p-6 lg:col-span-4 lg:p-8">
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
                    <span>{collectionOf(current)}</span>
                    {current.videoDuration ? (
                      <span className="inline-flex items-center gap-1.5 text-ash">
                        <Film className="h-3 w-3" aria-hidden /> {current.videoDuration}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="display mt-4 text-3xl leading-none text-bone">{current.title}</h3>
                  {current.caption ? (
                    <p className="mt-5 text-sm leading-[1.8] text-bone/60">{current.caption}</p>
                  ) : null}
                </div>

                <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      aria-label="Previous item"
                      className="flex h-10 w-10 items-center justify-center border border-white/15 text-bone transition-colors hover:border-blood"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => step(1)}
                      aria-label="Next item"
                      className="flex h-10 w-10 items-center justify-center border border-white/15 text-bone transition-colors hover:border-blood"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
                    {String((active ?? 0) + 1).padStart(2, "0")} / {String(filtered.length).padStart(2, "0")}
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
