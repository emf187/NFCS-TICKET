import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";
import { Reveal } from "@/components/reveal";
import { formatEventDay, formatEventYear } from "@/lib/dates";
import { venueLabel } from "@/lib/event-display";
import type { EventRecord, SiteContent } from "@/lib/types";

export function FeatureSection({
  content,
  event,
}: {
  content: SiteContent["feature"];
  event: EventRecord;
}) {
  const year = formatEventYear(event.event_date, event.timezone);
  const customDetails = content.details.filter(
    (detail) => !["date", "venue"].includes(detail.label.trim().toLowerCase()),
  );
  const details = [
    ...customDetails,
    { label: "Date", value: formatEventDay(event.event_date, event.timezone) },
    { label: "Venue", value: venueLabel(event) },
  ];

  return (
    <section id="ofugaga" className="relative overflow-hidden border-b border-white/10 bg-ink py-20 sm:py-28 lg:py-32">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <Image
          src={content.backdropUrl}
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-center opacity-[0.12] saturate-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink" />
      </div>

      <div className="page-shell relative">
        <Reveal>
          <div className="flex flex-col justify-between gap-4 border-b border-white/15 pb-5 sm:flex-row sm:items-center">
            <p className="eyebrow text-blood">{content.eyebrow}</p>
            <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-ash">
              {content.label} · A live stage work
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-12 lg:mt-16 lg:grid-cols-12 lg:gap-16">
          <Reveal className="lg:col-span-5" y={40}>
            <div className="relative mx-auto max-w-md lg:sticky lg:top-28">
              <div className="absolute -right-3 -top-3 hidden h-full w-full border border-blood/50 md:block" aria-hidden />
              <div className="relative aspect-[2/3] overflow-hidden border border-white/15 bg-coal shadow-[0_30px_80px_rgba(0,0,0,0.55)]">
                <Image
                  src={content.posterUrl}
                  alt={content.posterAlt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 38vw"
                  className="object-cover"
                  priority={false}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between gap-4 p-5">
                  <div>
                    <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-bone/60">
                      {content.presentedBy}
                    </p>
                    <p className="mt-1 font-display text-xl text-bone">{content.name}</p>
                  </div>
                  <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-blood">{year}</span>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                <span>One sitting · No interval</span>
                <span>{event.city}</span>
              </div>
            </div>
          </Reveal>

          <div className="lg:col-span-7 lg:pt-4">
            <Reveal>
              <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-blood">
                {content.presentedBy}
              </p>
              <h2 className="display mt-4 text-[clamp(4.2rem,12vw,10rem)] text-bone">
                {content.name}
              </h2>
              <p className="mt-6 max-w-xl font-serif text-[clamp(1.5rem,3vw,2.15rem)] italic leading-[1.25] text-bone/85">
                {content.logline}
              </p>
            </Reveal>

            <Reveal delay={0.08}>
              <div className="mt-8 max-w-2xl space-y-5 text-[15px] leading-[1.85] text-bone/60">
                {content.body.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </Reveal>

            <Reveal delay={0.14}>
              <dl className="mt-10 grid grid-cols-2 gap-x-8 border-t border-white/15">
                {details.map((detail) => (
                  <div key={detail.label} className="border-b border-white/10 py-4">
                    <dt className="font-mono text-[8px] uppercase tracking-[0.2em] text-ash">{detail.label}</dt>
                    <dd className="mt-1.5 text-sm text-bone/85">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>

            <Reveal delay={0.18}>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link href="/#tickets" className="btn-primary">
                  {content.ctaLabel} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
                <Link href="/#trailer" className="btn-ghost">
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
                  Watch the first look
                </Link>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
