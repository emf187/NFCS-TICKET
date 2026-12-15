import { ArchiveGrid } from "@/components/archive-grid";
import { AccentTitle } from "@/components/accent-title";
import { Reveal } from "@/components/reveal";
import type { SiteContent } from "@/lib/types";

export function ArchiveSection({ content }: { content: SiteContent["archive"] }) {
  return (
    <section id="archive" className="relative border-b border-white/10 bg-coal/30 py-20 sm:py-28 lg:py-32">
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
          <Reveal className="lg:col-span-5 lg:pb-2" delay={0.08}>
            <p className="max-w-md text-[15px] leading-[1.85] text-bone/60">{content.intro}</p>
          </Reveal>
        </div>

        <ArchiveGrid items={content.items} />
      </div>
    </section>
  );
}
