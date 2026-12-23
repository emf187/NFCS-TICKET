import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Play } from "lucide-react";
import { HeroMedia } from "@/components/hero-media";
import { Countdown } from "@/components/countdown";
import { FadeIn, Reveal } from "@/components/reveal";
import { formatEventBadge, formatEventDate, formatEventTime, formatEventYear } from "@/lib/dates";
import type { EventRecord, SiteContent } from "@/lib/types";

function Headline({ text, accent }: { text: string; accent: string }) {
  return (
    <>
      {text.split("\n").map((line, lineIndex) => {
        const index = line.indexOf(accent);
        return (
          <span key={`${line}-${lineIndex}`} className="block">
            {index === -1 ? (
              line
            ) : (
              <>
                {line.slice(0, index)}
                <em className="font-serif font-normal italic tracking-[-0.02em] text-blood">
                  {line.slice(index, index + accent.length)}
                </em>
                {line.slice(index + accent.length)}
              </>
            )}
          </span>
        );
      })}
    </>
  );
}

export function Hero({
  hero,
  feature,
  event,
  seatsRemaining,
  hasTickets,
  hasPaymentWindows = false,
}: {
  hero: SiteContent["hero"];
  feature: SiteContent["feature"];
  event: EventRecord;
  seatsRemaining: number;
  hasTickets: boolean;
  hasPaymentWindows?: boolean;
}) {
  const lowSeats =
    seatsRemaining > 0 && seatsRemaining <= Math.max(20, Math.round(event.capacity * 0.12));
  const availability = hasTickets
    ? seatsRemaining <= 0
      ? "House full"
      : lowSeats
        ? `Only ${seatsRemaining} seats left`
        : `${seatsRemaining} seats left`
    : hasPaymentWindows
      ? "Admissions open"
      : "Admissions open soon";
  const eventYear = formatEventYear(event.event_date, event.timezone);

  return (
    <section className="relative min-h-[100svh] overflow-hidden bg-ink pt-[76px]">
      <HeroMedia
        posterUrl={hero.posterUrl}
        videoUrl={hero.videoUrl}
        alt={feature.posterAlt}
        slides={hero.slides}
      />

      <div className="page-shell relative z-10 flex min-h-[calc(100svh-76px)] flex-col justify-between pb-8 pt-7 sm:pb-10">
        <FadeIn delay={0.2}>
          <div className="flex items-center justify-between gap-6 border-b border-white/15 pb-4">
            <p className="eyebrow text-bone/70">
              {feature.presentedBy || "NFCS Art Group presents"}
            </p>
            <div className="flex items-center gap-5 sm:gap-8">
              <p className="hidden font-mono text-[9px] uppercase tracking-[0.22em] text-ash sm:block">
                {event.city?.trim() || "Location to be announced"}
              </p>
              <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-blood">
                {formatEventBadge(event.event_date, event.timezone)}
              </p>
            </div>
          </div>
        </FadeIn>

        <div className="relative flex flex-1 flex-col justify-center py-14 lg:py-20">
          <FadeIn delay={0.35}>
            <p className="eyebrow mb-6 flex items-center gap-3 text-bone/60">
              <span className="inline-block h-px w-8 bg-blood" aria-hidden />
              {hero.eyebrow}
            </p>
          </FadeIn>

          <Reveal delay={0.45} y={36}>
            <h1 className="display text-[clamp(3.1rem,9.7vw,9.2rem)] text-bone">
              <Headline text={hero.headline} accent={hero.accent} />
            </h1>
          </Reveal>

          <FadeIn delay={0.8}>
            <div className="mt-9 flex items-center gap-4">
              <span className="h-px w-12 bg-blood" aria-hidden />
              <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-bone/70">
                The main play · {feature.name}
              </p>
            </div>
          </FadeIn>

          <div className="pointer-events-none absolute right-0 top-1/2 hidden -translate-y-1/2 xl:block">
            <p className="vertical-label font-mono text-[9px] uppercase tracking-[0.38em] text-bone/40">
              {feature.name} · A stage play in one sitting · {eventYear}
            </p>
          </div>
        </div>

        <FadeIn delay={0.95}>
          <div className="grid gap-8 border-t border-white/15 pt-7 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-5">
              <p className="max-w-md text-[15px] leading-relaxed text-bone/70">{hero.support}</p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link href="/#tickets" className="btn-primary">
                  Claim your ticket <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
                <Link href="/#trailer" className="btn-ghost">
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
                  First look
                </Link>
              </div>
            </div>

            <div className="flex items-end justify-between gap-6 lg:col-span-7 lg:justify-end lg:gap-12">
              <div className="hidden text-right sm:block">
                <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ash">Start</p>
                <p className="mt-1.5 font-display text-lg text-bone">
                  {formatEventTime(event.event_date, event.timezone)}
                </p>
                <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.18em] text-blood">
                  {availability}
                </p>
              </div>
              <div className="border-white/15 sm:border-l sm:pl-12">
                <Countdown target={event.event_date} />
              </div>
            </div>
          </div>
        </FadeIn>

        <div className="mt-8 flex items-center justify-between gap-4">
          <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ash">
            {formatEventDate(event.event_date)}
          </p>
          <span className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.2em] text-ash">
            Scroll
            <ArrowDownRight className="h-3 w-3" aria-hidden />
          </span>
        </div>
      </div>
    </section>
  );
}
