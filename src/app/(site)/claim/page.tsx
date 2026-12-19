import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Clock, QrCode, ShieldCheck } from "lucide-react";
import { ClaimForm } from "@/components/claim-form";
import { formatEventDate } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/env";
import { venueLabel } from "@/lib/event-display";
import { getPublicEventData } from "@/lib/event";

export const metadata: Metadata = {
  title: "Claim your QR pass",
  description:
    "Paid through a Paystack payment window? Claim your personal QR admission pass for ART FIESTA AT 10.",
  alternates: { canonical: "/claim" },
};

const STEPS = [
  {
    number: "01",
    title: "Pay in a payment window",
    text: "Open the Premium or Regular seats window from Admissions and complete payment on Paystack.",
    icon: QrCode,
  },
  {
    number: "02",
    title: "Keep your reference",
    text: "Copy the payment reference shown on your Paystack receipt. You will also get it by email from Paystack.",
    icon: Clock,
  },
  {
    number: "03",
    title: "Generate your QR pass",
    text: "Submit the reference with the same details you paid with. Once verified, your personal QR pass opens on screen and is emailed to you.",
    icon: CheckCircle2,
  },
];

export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ window?: string }>;
}) {
  const params = await searchParams;
  const { event, content } = await getPublicEventData();
  const windows = content.tickets.paymentWindows;
  const contactEmail = content.contact.email;
  const requestedWindow = typeof params.window === "string" ? params.window : undefined;

  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-ink pb-24 pt-[120px] sm:pt-[150px]">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage: "url(/media/about-theatre.jpg)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "saturate(0.3)",
        }}
        aria-hidden
      />
      <div className="absolute inset-0 bg-gradient-to-b from-ink via-ink/85 to-ink" aria-hidden />

      <div className="page-shell relative">
        <div className="max-w-4xl">
          <p className="eyebrow flex items-center gap-3 text-blood">
            <span className="inline-block h-px w-8 bg-blood" aria-hidden />
            Paystack payment windows
          </p>
          <h1 className="display mt-5 text-[clamp(2.7rem,7vw,5.8rem)] leading-[0.88] text-bone">
            PAID ON PAYSTACK?
            <br />
            <span className="text-blood">GET YOUR QR PASS.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-[15px] leading-[1.85] text-bone/60">
            If you paid for Premium or Regular seats through the Paystack payment window, claim your
            personal QR admission pass here. We check the payment with Paystack before the pass is
            generated.
          </p>
          <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
            {event.name} · {formatEventDate(event.event_date)} · {venueLabel(event)}
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-6 lg:col-span-5">
            <ol className="space-y-3">
              {STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <li
                    key={step.number}
                    className="flex gap-4 border border-white/10 bg-ink/70 p-4 sm:p-5"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-blood/40 bg-blood/[0.08] text-blood">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-blood">
                        {step.number} / Step
                      </p>
                      <p className="mt-1 font-display text-lg leading-tight text-bone">
                        {step.title}
                      </p>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-bone/55">{step.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="border border-white/10 bg-ink/70 p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-ash">
                  Payment windows
                </p>
                <Link
                  href="/#tickets"
                  className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/65 transition-colors hover:text-bone"
                >
                  Admissions <ArrowUpRight className="h-3 w-3" aria-hidden />
                </Link>
              </div>
              {windows.length ? (
                <ul className="mt-4 space-y-2.5">
                  {windows.map((item, index) => (
                    <li key={item.id}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-4 border border-white/12 bg-white/[0.02] px-4 py-3.5 transition-colors hover:border-blood/50"
                      >
                        <span>
                          <span className="block font-mono text-[8px] uppercase tracking-[0.18em] text-blood">
                            {String(index + 1).padStart(2, "0")} · Paystack
                          </span>
                          <span className="mt-1 block font-display text-xl leading-none text-bone">
                            {item.label}
                          </span>
                        </span>
                        <ArrowUpRight
                          className="h-4 w-4 shrink-0 text-ash transition-colors group-hover:text-bone"
                          aria-hidden
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[12px] leading-relaxed text-bone/55">
                  No payment windows are open right now. Check Admissions again shortly, or email{" "}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="text-bone underline decoration-blood underline-offset-4"
                  >
                    {contactEmail}
                  </a>
                  .
                </p>
              )}
              <p className="mt-4 flex items-start gap-2.5 text-[11px] leading-relaxed text-ash">
                <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
                Paystack handles the payment. We never see or store your card details.
              </p>
            </div>

            <p className="text-[12px] leading-relaxed text-bone/45">
              Paid but cannot find your reference, or used a different email? Email{" "}
              <a
                href={`mailto:${contactEmail}`}
                className="text-bone underline decoration-blood underline-offset-4"
              >
                {contactEmail}
              </a>{" "}
              with your receipt and the organiser will help.
            </p>
          </div>

          <div className="lg:col-span-7">
            {windows.length ? (
              <ClaimForm
                windows={windows}
                defaultWindowId={requestedWindow}
                contactEmail={contactEmail}
                configured={isSupabaseConfigured}
              />
            ) : (
              <div className="border border-white/12 bg-coal/60 p-6 sm:p-8">
                <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
                  Claim window closed
                </p>
                <h2 className="display mt-3 text-[clamp(2rem,4vw,3.1rem)] leading-[0.9] text-bone">
                  NO PAYMENT WINDOWS OPEN.
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-bone/55">
                  There is nothing to claim until the organiser publishes the next Paystack payment
                  window. Return to{" "}
                  <Link href="/#tickets" className="text-bone underline decoration-blood underline-offset-4">
                    Admissions
                  </Link>{" "}
                  or email{" "}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="text-bone underline decoration-blood underline-offset-4"
                  >
                    {contactEmail}
                  </a>
                  .
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
