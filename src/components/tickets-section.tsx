import Link from "next/link";
import { ArrowUpRight, Check, CreditCard, Lock, QrCode } from "lucide-react";
import { AccentTitle } from "@/components/accent-title";
import { Reveal } from "@/components/reveal";
import { formatEventDate } from "@/lib/dates";
import { venueLabel } from "@/lib/event-display";
import { splitInstallmentAmounts } from "@/lib/installments";
import { formatMoney } from "@/lib/money";
import type { EventRecord, SiteContent, TicketTypeAvailability } from "@/lib/types";

function Availability({ remaining, capacity }: { remaining: number; capacity: number }) {
  const ratio = capacity > 0 ? Math.max(0, Math.min(1, remaining / capacity)) : 0;
  const low = remaining > 0 && remaining <= 40;
  return (
    <div>
      <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em]">
        <span className={low ? "text-blood" : "text-ash"}>
          {remaining === 0 ? "Sold out" : low ? `Only ${remaining} left` : `${remaining} of ${capacity} available`}
        </span>
        <span className="text-ash-dark">{Math.round(ratio * 100)}%</span>
      </div>
      <div className="mt-2 h-px w-full bg-white/10">
        <div
          className={`h-px ${low ? "bg-blood" : "bg-bone/50"}`}
          style={{ width: `${Math.max(ratio * 100, remaining > 0 ? 2 : 0)}%` }}
        />
      </div>
    </div>
  );
}

export function TicketsSection({
  content,
  event,
  ticketTypes,
  seatsRemaining,
  contactEmail,
}: {
  content: SiteContent["tickets"];
  event: EventRecord;
  ticketTypes: TicketTypeAvailability[];
  seatsRemaining: number;
  contactEmail: string;
}) {
  const exists = ticketTypes.length > 0;
  const soldOut = exists && ticketTypes.every((type) => type.remaining === 0);
  const paymentWindows = content.paymentWindows;
  const hasWindows = paymentWindows.length > 0;
  const hasAdmissions = exists || hasWindows;
  const anyInstallments =
    event.installments_enabled &&
    ticketTypes.some(
      (type) =>
        Boolean(type.installment_total_kobo && type.installment_total_kobo > 0) &&
        Boolean(type.installment_count && type.installment_count >= 2),
    );

  const details = [
    { label: "Date", value: formatEventDate(event.event_date) },
    {
      label: "Venue",
      value: venueLabel(event),
    },
    {
      label: "Capacity",
      value: exists
        ? seatsRemaining <= 0
          ? `House full · ${event.capacity} seats`
          : `${seatsRemaining} of ${event.capacity} seats remain`
        : `${event.capacity} seats in the house`,
    },
    {
      label: "Admission",
      value: hasWindows && !exists ? "Personal · QR-verified · one scan" : "Personal · seat-numbered · QR verified",
    },
  ];

  return (
    <section id="tickets" className="paper relative overflow-hidden py-20 sm:py-28 lg:py-32">
      <div className="page-shell">
        <div className="grid gap-8 border-b border-ink/15 pb-10 lg:grid-cols-12 lg:items-end">
          <Reveal className="lg:col-span-7">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-blood">
              {content.eyebrow}
            </p>
            <AccentTitle
              title={content.title}
              accent={content.accent}
              className="display mt-5 text-[clamp(2.9rem,7vw,6.2rem)] text-ink"
            />
          </Reveal>
          <Reveal className="lg:col-span-5 lg:pb-2" delay={0.08}>
            <p className="max-w-md text-[15px] leading-[1.85] text-ink/65">{content.note}</p>
            {anyInstallments ? (
              <p className="mt-4 inline-flex max-w-md border border-blood/25 bg-blood/[0.04] px-3.5 py-2.5 font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-ink/70">
                <CreditCard className="mr-2.5 mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
                Pay in full or by installments. Each category shows its full price, installment
                total and schedule. Passes issue only when fully paid.
              </p>
            ) : null}
          </Reveal>
        </div>

        {!hasAdmissions ? (
          <Reveal className="mt-10" y={32}>
            <div className="relative overflow-hidden border border-ink/20 bg-ink">
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                aria-hidden
              >
                <span className="display text-[34vw] leading-none text-transparent [-webkit-text-stroke:1px_rgba(245,241,241,0.055)]">
                  X
                </span>
              </div>
              <div className="relative grid gap-10 p-8 sm:p-12 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7">
                  <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
                    Box office · Not yet open
                  </p>
                  <p className="display mt-4 text-[clamp(2.2rem,5vw,3.8rem)] text-bone">
                    ADMISSIONS SOON.
                  </p>
                  <p className="mt-5 max-w-lg text-[15px] leading-[1.8] text-bone/55">
                    The categories and prices for this edition are being finalised. The box office
                    opens here. No category is on sale until the organiser publishes it — check back
                    shortly.
                  </p>
                </div>
                <div className="lg:col-span-5 lg:border-l lg:border-white/10 lg:pl-10">
                  <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-ash">
                    What to expect
                  </p>
                  <ul className="mt-4 space-y-3">
                    {[
                      `A limited house — ${event.capacity} seats, no more.`,
                      "Secure payment through Paystack.",
                      "A personal QR pass issued after payment.",
                    ].map((item) => (
                      <li key={item} className="flex gap-3 text-sm leading-relaxed text-bone/70">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-blood" aria-hidden />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="mt-6 inline-flex font-mono text-[9px] uppercase tracking-[0.2em] text-bone underline decoration-blood decoration-1 underline-offset-8"
                  >
                    Enquire about the box office
                  </a>
                </div>
              </div>
            </div>
          </Reveal>
        ) : (
          <>
            {hasWindows ? (
              <Reveal className="mt-10" y={32}>
                <div className="relative overflow-hidden border border-ink/20 bg-ink">
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    aria-hidden
                  >
                    <span className="display text-[34vw] leading-none text-transparent [-webkit-text-stroke:1px_rgba(245,241,241,0.055)]">
                      X
                    </span>
                  </div>
                  <div className="relative p-6 sm:p-10">
                    <div className="grid gap-6 border-b border-white/10 pb-8 lg:grid-cols-12 lg:items-end">
                      <div className="lg:col-span-8">
                        <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
                          Box office · Paystack payment windows
                        </p>
                        <p className="display mt-4 text-[clamp(2.1rem,4.8vw,3.8rem)] leading-[0.9] text-bone">
                          PAY, THEN GET YOUR QR PASS.
                        </p>
                        <p className="mt-5 max-w-2xl text-[15px] leading-[1.8] text-bone/55">
                          Choose your seat class below and pay in the secure Paystack window. Keep
                          the payment reference from your receipt, then claim your personal QR pass.
                        </p>
                      </div>
                      <ol className="grid gap-2.5 lg:col-span-4">
                        {[
                          ["01", "Open a payment window"],
                          ["02", "Pay and keep the reference"],
                          ["03", "Claim your QR pass"],
                        ].map(([number, text]) => (
                          <li
                            key={number}
                            className="flex items-center gap-3 border border-white/10 bg-white/[0.02] px-3.5 py-3 font-mono text-[9px] uppercase tracking-[0.14em] text-bone/65"
                          >
                            <span className="text-blood">{number}</span>
                            {text}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div
                      className={`mt-8 grid gap-5 ${
                        paymentWindows.length === 1 ? "" : "md:grid-cols-2"
                      }`}
                    >
                      {paymentWindows.map((window, index) => (
                        <article
                          key={window.id}
                          className="group relative flex flex-col overflow-hidden border border-white/12 bg-white/[0.025] p-6 transition-colors duration-300 hover:border-blood/50"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="font-mono text-[8px] uppercase tracking-[0.24em] text-blood">
                                {String(index + 1).padStart(2, "0")} · Payment window
                              </p>
                              <h3 className="display mt-3 text-[clamp(1.9rem,3.4vw,2.8rem)] leading-[0.9] text-bone">
                                {window.label}
                              </h3>
                            </div>
                            <span className="mt-1 shrink-0 border border-white/15 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                              Paystack
                            </span>
                          </div>

                          {window.description ? (
                            <p className="mt-4 max-w-md text-[13px] leading-[1.75] text-bone/55">
                              {window.description}
                            </p>
                          ) : null}

                          <div className="mt-auto flex flex-wrap items-center gap-3 pt-7">
                            <a
                              href={window.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-primary !px-5 !py-3.5"
                            >
                              Open payment window
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                            </a>
                            <Link
                              href={`/claim?window=${encodeURIComponent(window.id)}`}
                              className="inline-flex items-center gap-2 border border-white/15 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
                            >
                              <QrCode className="h-3.5 w-3.5" aria-hidden /> Already paid? Claim QR
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>

                    <div className="mt-7 flex flex-col gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                      <p className="inline-flex max-w-2xl items-start gap-2.5 text-[12px] leading-relaxed text-bone/55">
                        <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-blood" aria-hidden />
                        One QR pass is issued per confirmed payment. Every payment is checked
                        server-side; if Paystack confirmation is delayed, the organiser confirms it
                        from the Paystack dashboard.
                      </p>
                      <Link href="/claim" className="btn-ghost shrink-0 !px-4 !py-3">
                        Claim your QR pass
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </div>
                  </div>
                </div>
              </Reveal>
            ) : null}

            {exists ? (
              <>
                {hasWindows ? (
                  <Reveal className="mt-12">
                    <div className="flex flex-col gap-3 border-b border-ink/15 pb-5 lg:flex-row lg:items-end lg:justify-between">
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
                          Box office · Card &amp; transfer
                        </p>
                        <p className="display mt-2 text-[clamp(1.8rem,3.2vw,2.6rem)] leading-[0.9] text-ink">
                          CHOOSE A CATEGORY.
                        </p>
                      </div>
                      <p className="max-w-md text-sm leading-relaxed text-ink/55">
                        Reserved seats at checkout with your account. Payment is verified by
                        Paystack, and the QR pass is issued when the order is fully paid.
                      </p>
                    </div>
                  </Reveal>
                ) : null}

                <div
                  className={`${
                    hasWindows ? "mt-7" : "mt-10"
                  } grid gap-6 md:grid-cols-2 xl:grid-cols-3`}
                >
                  {ticketTypes.map((type, index) => {
                    const remaining = type.remaining;
                    const sold = remaining === 0;
                    const installmentTotal = type.installment_total_kobo;
                    const installmentCount = type.installment_count;
                    const hasInstallments =
                      event.installments_enabled &&
                      Boolean(installmentTotal && installmentTotal > 0) &&
                      Boolean(installmentCount && installmentCount >= 2);
                    let installmentAmounts: number[] = [];
                    if (hasInstallments && installmentTotal && installmentCount) {
                      try {
                        installmentAmounts = splitInstallmentAmounts(installmentTotal, installmentCount);
                      } catch {
                        installmentAmounts = [];
                      }
                    }
                    const installmentExtraKobo =
                      hasInstallments && installmentTotal ? installmentTotal - type.price_kobo : 0;
                    return (
                      <Reveal key={type.id} delay={index * 0.07} y={30}>
                        <article
                          className={`ticket-card flex h-full flex-col ${sold ? "opacity-55" : ""}`}
                          style={{ ["--notch" as string]: "72%" }}
                        >
                          <div className="flex flex-1 flex-col p-6 sm:p-7">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <p className="font-mono text-[8px] uppercase tracking-[0.26em] text-blood">
                                  {String(index + 1).padStart(2, "0")} · Admission
                                </p>
                                <h3 className="display mt-3 text-[clamp(1.7rem,3vw,2.6rem)] leading-[0.9] text-bone">
                                  {type.name}
                                </h3>
                              </div>
                              <span className="mt-1 shrink-0 border border-white/15 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                                {sold ? "Sold out" : "On sale"}
                              </span>
                            </div>

                            {type.description ? (
                              <p className="mt-4 text-[13px] leading-[1.75] text-bone/55">
                                {type.description}
                              </p>
                            ) : null}

                            {type.benefits.length ? (
                              <ul className="mt-5 space-y-2">
                                {type.benefits.map((benefit) => (
                                  <li
                                    key={benefit}
                                    className="flex gap-2.5 text-[12px] leading-relaxed text-bone/65"
                                  >
                                    <Check
                                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blood/80"
                                      aria-hidden
                                    />
                                    {benefit}
                                  </li>
                                ))}
                              </ul>
                            ) : null}

                            <div className="mt-auto pt-6">
                              <Availability remaining={remaining} capacity={type.capacity} />
                            </div>
                          </div>

                          <div className="ticket-stub flex flex-wrap items-end justify-between gap-5 border-t border-white/10 bg-white/[0.02] p-6 sm:p-7">
                            <div className="min-w-[190px] flex-1">
                              <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ash">
                                Full payment · per seat
                              </p>
                              <p className="mt-1.5 font-display text-[clamp(1.6rem,3vw,2.2rem)] leading-none text-bone">
                                {formatMoney(type.price_kobo)}
                              </p>
                              {hasInstallments && installmentTotal && installmentCount ? (
                                <div className="mt-3 border-t border-white/10 pt-3">
                                  <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-bone/65">
                                    Installments · {formatMoney(installmentTotal)} total
                                  </p>
                                  {installmentAmounts.length ? (
                                    <p className="mt-1.5 break-words font-mono text-[9px] leading-relaxed text-ash">
                                      {installmentAmounts.map((amount) => formatMoney(amount)).join(" + ")}
                                    </p>
                                  ) : null}
                                  {installmentExtraKobo > 0 ? (
                                    <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-blood">
                                      +{formatMoney(installmentExtraKobo)} more than paying in full
                                    </p>
                                  ) : null}
                                </div>
                              ) : (
                                <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                                  One payment · installments not available
                                </p>
                              )}
                            </div>
                            {sold ? (
                              <span className="border border-white/10 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.18em] text-ash">
                                Unavailable
                              </span>
                            ) : (
                              <Link
                                href={`/checkout?type=${type.id}`}
                                className="btn-primary !px-5 !py-3.5"
                              >
                                Choose
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                              </Link>
                            )}
                          </div>
                        </article>
                      </Reveal>
                    );
                  })}
                </div>

                {soldOut ? (
                  <Reveal className="mt-8" delay={0.1}>
                    <div className="border border-blood/30 bg-blood/[0.04] p-5 text-sm text-ink/70">
                      {content.soldOut}
                    </div>
                  </Reveal>
                ) : null}
              </>
            ) : null}

            <Reveal className="mt-12" delay={0.15}>
              <dl className="grid gap-6 border-y border-ink/15 py-6 sm:grid-cols-2 lg:grid-cols-4">
                {details.map((detail) => (
                  <div key={detail.label}>
                    <dt className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink/45">
                      {detail.label}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-snug text-ink/80">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>

            <Reveal className="mt-7" delay={0.18}>
              <div className="flex flex-col gap-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink/50 sm:flex-row sm:items-center sm:justify-between">
                <p className="inline-flex items-start gap-2.5">
                  <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
                  Secure payment via Paystack · server-verified
                </p>
                <p className="inline-flex items-start gap-2.5">
                  <QrCode className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
                  QR pass · one scan per ticket
                </p>
              </div>
            </Reveal>
          </>
        )}
      </div>
    </section>
  );
}
