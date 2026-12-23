import Image from "next/image";
import { AccentTitle } from "@/components/accent-title";
import { Reveal } from "@/components/reveal";
import type { SiteContent } from "@/lib/types";

export function ScheduleSection({ content }: { content: SiteContent["schedule"] }) {
  return (
    <section
      id="schedule"
      className="relative border-b border-white/10 bg-coal/30 py-20 sm:py-28 lg:py-32"
    >
      <div className="page-shell">
        <div className="grid gap-8 border-b border-white/15 pb-10 lg:grid-cols-12 lg:items-end">
          <Reveal className="lg:col-span-7">
            <p className="eyebrow text-blood">{content.eyebrow}</p>
            <AccentTitle
              title={content.title}
              accent={content.accent}
              className="display mt-5 text-[clamp(2.9rem,7vw,6.2rem)] text-bone"
            />
          </Reveal>
          <Reveal className="lg:col-span-5 lg:pb-2" delay={0.1}>
            <p className="max-w-md text-[15px] leading-[1.85] text-bone/60">{content.intro}</p>
            {content.note ? (
              <p className="mt-4 max-w-md font-mono text-[9px] uppercase leading-relaxed tracking-[0.16em] text-ash">
                {content.note}
              </p>
            ) : null}
          </Reveal>
        </div>

        <ol className="mt-12 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 xl:grid-cols-5">
          {content.items.map((item, index) => (
            <li key={item.id}>
              <Reveal delay={(index % 5) * 0.06} y={24}>
                <article className="group flex h-full flex-col">
                  <div className="relative aspect-[3/4] overflow-hidden border border-white/10 bg-coal">
                    <div
                      aria-hidden
                      className="archive-shimmer pointer-events-none absolute inset-0"
                    />
                    <Image
                      src={item.posterUrl}
                      alt={item.posterAlt || item.title}
                      fill
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                      className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-ink/15"
                      aria-hidden
                    />
                    <div className="absolute left-4 top-4 flex items-center gap-2.5">
                      <span className="font-mono text-[10px] tracking-[0.2em] text-blood">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="h-px w-6 bg-bone/35" aria-hidden />
                    </div>
                    {item.tag ? (
                      <p className="absolute bottom-4 left-4 right-4 flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.2em] text-bone/85">
                        <span className="h-[2px] w-3 shrink-0 bg-blood" aria-hidden />
                        <span className="truncate">{item.tag}</span>
                      </p>
                    ) : null}
                  </div>
                  <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                    {item.time || "Time to be announced"}
                  </p>
                  <h3 className="display mt-2 text-[1.3rem] leading-[0.95] text-bone sm:text-[1.55rem]">
                    {item.title}
                  </h3>
                  {item.description ? (
                    <p className="mt-2.5 text-[12px] leading-[1.7] text-bone/50">
                      {item.description}
                    </p>
                  ) : null}
                </article>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
