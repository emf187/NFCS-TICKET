import Image from "next/image";
import { AccentTitle } from "@/components/accent-title";
import { Reveal } from "@/components/reveal";
import type { SiteContent } from "@/lib/types";

export function ExperienceSection({ content }: { content: SiteContent["experience"] }) {
  return (
    <section id="night" className="relative border-b border-white/10 bg-ink py-20 sm:py-28 lg:py-32">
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
          </Reveal>
        </div>

        <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-6 lg:gap-8">
          {content.items.map((item, index) => (
            <Reveal
              key={item.id}
              delay={index * 0.08}
              className={index === 1 ? "md:mt-12" : index === 2 ? "md:mt-6" : ""}
            >
              <article className="group">
                <div className="relative aspect-[3/4] overflow-hidden border border-white/10 bg-coal">
                  <Image
                    src={item.imageUrl}
                    alt={item.imageAlt}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-ink/10" />
                  <div className="absolute left-5 top-5 flex items-center gap-3">
                    <span className="font-mono text-[10px] tracking-[0.2em] text-blood">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="h-px w-8 bg-bone/30" aria-hidden />
                  </div>
                  <p className="absolute bottom-5 left-5 font-mono text-[9px] uppercase tracking-[0.24em] text-bone/70">
                    {item.act}
                  </p>
                </div>
                <h3 className="display mt-5 text-3xl text-bone sm:text-4xl">{item.title}</h3>
                <p className="mt-3 text-sm leading-[1.8] text-bone/55">{item.description}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
