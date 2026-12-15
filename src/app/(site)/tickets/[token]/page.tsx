import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Download, Info, ShieldAlert } from "lucide-react";
import { formatEventDate } from "@/lib/dates";
import { venueLabel } from "@/lib/event-display";
import { getPublicTicketByToken } from "@/lib/orders";
import { ticketQrDataUrl } from "@/lib/qr";

export const metadata: Metadata = {
  title: "Your admission pass",
  robots: { index: false, follow: false, nocache: true },
};

export default async function PassPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/i.test(token)) notFound();

  const pass = await getPublicTicketByToken(token).catch(() => null);
  if (!pass) notFound();

  const qr = await ticketQrDataUrl(pass.ticket.ticket_code).catch(() => "");
  const admitted = pass.ticket.status === "checked_in";
  const revoked = pass.ticket.status === "refunded" || pass.ticket.status === "cancelled";

  return (
    <div className="min-h-[100svh] bg-ink pb-24 pt-[110px] sm:pt-[140px]">
      <div className="page-shell">
        <Link
          href="/account/tickets"
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-ash transition-colors hover:text-bone"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> My passes
        </Link>

        <div className="mx-auto mt-8 max-w-3xl">
          <div className="mb-5 flex items-end justify-between gap-4 border-b border-white/12 pb-4">
            <div>
              <p className="eyebrow text-blood">Admission pass · Tenth edition</p>
              <h1 className="display mt-3 text-[clamp(2.2rem,5.4vw,3.8rem)] leading-none text-bone">
                {pass.event.name}
              </h1>
            </div>
            <span
              className={`border px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] ${
                revoked
                  ? "border-blood/60 text-blood"
                  : admitted
                    ? "border-emerald-500/40 text-emerald-300"
                    : "border-white/25 text-bone/70"
              }`}
            >
              {revoked ? "Void" : admitted ? "Admitted" : "Valid"}
            </span>
          </div>

          <div className="relative overflow-hidden border border-white/20 bg-coal">
            <div className="bg-blood px-5 py-2.5">
              <p className="font-mono text-[8px] uppercase tracking-[0.26em] text-white/90">
                One person · one scan · no re-entry
              </p>
            </div>

            <div className="grid md:grid-cols-12">
              <div className="border-b border-white/10 p-6 sm:p-8 md:col-span-7 md:border-b-0 md:border-r">
                <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ash">Attendee</p>
                <p className="mt-2 font-display text-[clamp(1.8rem,4vw,2.8rem)] leading-[0.95] text-bone">
                  {pass.attendee.full_name}
                </p>

                <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5">
                  <div>
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Seat</dt>
                    <dd className="mt-1 font-display text-2xl text-bone">{pass.seatNumber}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                      Category
                    </dt>
                    <dd className="mt-1.5 text-sm text-bone/80">{pass.ticketType.name}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Date</dt>
                    <dd className="mt-1.5 text-[13px] leading-snug text-bone/80">
                      {formatEventDate(pass.event.event_date)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Venue</dt>
                    <dd className="mt-1.5 text-[13px] leading-snug text-bone/80">
                      {venueLabel(pass.event)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-7 border-t border-white/10 pt-4">
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Ticket code</p>
                  <p className="mt-1.5 font-mono text-sm tracking-[0.12em] text-bone">
                    {pass.ticket.ticket_code}
                  </p>
                  <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                    Order {pass.order.reference}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center p-6 sm:p-8 md:col-span-5">
                {revoked ? (
                  <div className="text-center">
                    <ShieldAlert className="mx-auto h-8 w-8 text-blood" aria-hidden />
                    <p className="display mt-4 text-2xl text-bone">PASS VOID</p>
                    <p className="mt-2 text-[11px] leading-relaxed text-ash">
                      This pass is {pass.ticket.status.replace("_", " ")} and cannot be admitted.
                    </p>
                  </div>
                ) : qr ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qr}
                      alt={`QR code for ${pass.ticket.ticket_code}`}
                      width={280}
                      height={280}
                      className="w-full max-w-[248px] bg-white p-3"
                    />
                    <p className="mt-3 text-center font-mono text-[8px] uppercase tracking-[0.2em] text-ash">
                      Scan at the door · raise screen brightness
                    </p>
                  </>
                ) : null}

                {admitted ? (
                  <p className="mt-4 inline-flex items-center gap-2 border border-emerald-500/40 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Checked in
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-white/10 bg-ink p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-relaxed text-bone/50">
                This pass is personal and non-transferable. A scanned pass cannot be reused.
              </p>
              {!revoked ? (
                <a
                  href={`/api/tickets/${pass.ticket.qr_token}/pdf`}
                  className="btn-ghost shrink-0 !px-4 !py-2.5"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden /> PDF
                </a>
              ) : null}
            </div>
          </div>

          <div className="mt-5 flex items-start gap-3 border border-white/10 p-4">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blood" aria-hidden />
            <p className="text-[11px] leading-relaxed text-ash">
              Keep this link private — anyone with it can display your pass. Bring photo ID if
              requested at the door. Doors close at the organiser&apos;s discretion; late admission
              is not guaranteed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
