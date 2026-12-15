import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AccentTitle } from "@/components/accent-title";
import { Reveal } from "@/components/reveal";
import type { SiteContent } from "@/lib/types";

export function AboutSection({
  content,
  city,
  capacity,
  year,
}: {
  content: SiteContent["about"];
  city: string;
  capacity: number;
  year: number;
}) {
  return (
    <section id="invitation" className="paper relative overflow-hidden py-20 sm:py-28">
      <div className="page-shell">
        <Reveal>
          <div className="flex flex-col justify-between gap-4 border-b border-ink/15 pb-5 sm:flex-row sm:items-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-blood">
              {content.eyebrow}
            </p>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink/50">
              NFCS Art Group · {city} · Tenth edition
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-12 lg:mt-16 lg:grid-cols-12 lg:gap-16">
          <Reveal className="lg:col-span-5" y={36}>
            <div className="relative">
              <div className="absolute -left-3 -top-3 hidden h-full w-full border border-blood/40 sm:block" aria-hidden />
              <div className="relative aspect-[4/5] overflow-hidden bg-ink">
                <Image
                  src={content.imageUrl}
                  alt={content.imageAlt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
                <p className="absolute bottom-5 left-5 right-5 font-mono text-[9px] uppercase leading-relaxed tracking-[0.2em] text-bone/80">
                  The room before the doors open.
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.2em] text-ink/50">
                <span>A decade in the making</span>
                <span className="text-blood">{year - 10} / {year}</span>
              </div>
            </div>
          </Reveal>

          <div className="lg:col-span-7">
            <Reveal>
              <AccentTitle
                title={content.title}
                accent={content.accent}
                className="display text-[clamp(2.8rem,6.6vw,6rem)] text-ink"
              />
            </Reveal>

            <Reveal delay={0.1}>
              <div className="mt-9 max-w-2xl space-y-5 text-[15px] leading-[1.85] text-ink/70">
                {content.body.map((paragraph, index) => (
                  <p key={index} className={index === 0 ? "text-lg leading-[1.75] text-ink/85" : ""}>
                    {paragraph}
                  </p>
                ))}
              </div>
            </Reveal>

            <Reveal delay={0.16}>
              <div className="mt-10 flex flex-col gap-6 border-t border-ink/15 pt-7 sm:flex-row sm:items-end sm:justify-between">
                <p className="max-w-md font-serif text-2xl italic leading-snug text-ink/80">
                  “{content.quote}”
                </p>
                <Link
                  href="/#ofugaga"
                  className="group inline-flex shrink-0 items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-blood"
                >
                  The main play
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </div>
            </Reveal>

            <Reveal delay={0.2}>
              <dl className="mt-10 grid grid-cols-3 divide-x divide-ink/15 border-y border-ink/15">
                {[
                  ["Ten", "Editions"],
                  [String(capacity), "Seats"],
                  ["One", "Night"],
                ].map(([value, label]) => (
                  <div key={label} className="px-4 py-5 first:pl-0 last:pr-0">
                    <dt className="font-mono text-[8px] uppercase tracking-[0.2em] text-ink/45">{label}</dt>
                    <dd className="mt-2 font-display text-2xl leading-none text-ink sm:text-3xl">{value}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
