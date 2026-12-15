import Link from "next/link";
import { ArrowUpRight, Download, Ticket as TicketIcon } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { formatEventDate } from "@/lib/dates";
import { getTicketsForUser } from "@/lib/orders";
import { ticketQrDataUrl } from "@/lib/qr";

export default async function AccountTicketsPage() {
  const session = await requireUser("/account/tickets");
  const tickets = await getTicketsForUser(session.user.id).catch(() => []);
  const qrCodes = await Promise.all(
    tickets.slice(0, 24).map((entry) => ticketQrDataUrl(entry.ticket.ticket_code).catch(() => "")),
  );

  return (
    <div>
      <p className="max-w-xl text-sm leading-relaxed text-bone/55">
        Every pass is personal, seat-numbered and scanned once at the door. Open a pass for the full
        QR code and a printable PDF. Keep your phone charged.
      </p>

      {tickets.length === 0 ? (
        <div className="mt-6 border border-dashed border-white/15 p-10 text-center">
          <TicketIcon className="mx-auto h-6 w-6 text-blood" aria-hidden />
          <p className="display mt-5 text-3xl text-bone">NO PASSES ISSUED YET.</p>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-bone/55">
            Passes appear once an order is fully paid. If you are on an installment plan, your
            receipts and remaining schedule are under your orders — a partial payment does not
            admit anyone.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/account" className="btn-ghost">
              View orders
            </Link>
            <Link href="/#tickets" className="btn-primary">
              Book seats <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {tickets.map((entry, index) => {
              const admitted = entry.ticket.status === "checked_in";
              const revoked = entry.ticket.status === "refunded" || entry.ticket.status === "cancelled";
              return (
                <article
                  key={entry.ticket.id}
                  className={`ticket-card flex flex-col ${revoked ? "opacity-50" : ""}`}
                  style={{ ["--notch" as string]: "68%" }}
                >
                  <div className="flex items-start justify-between gap-4 p-5">
                    <div>
                      <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-blood">
                        {admitted ? "Admitted" : revoked ? "Revoked" : "Valid pass"}
                      </p>
                      <h2 className="display mt-2 text-2xl leading-none text-bone">
                        {entry.attendee.full_name}
                      </h2>
                      <p className="mt-1.5 text-[11px] text-ash">{entry.ticketTypeName}</p>
                    </div>
                    {qrCodes[index] && !revoked ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qrCodes[index]}
                        alt={`QR code for ${entry.attendee.full_name}`}
                        width={72}
                        height={72}
                        className="h-[72px] w-[72px] bg-white p-1"
                      />
                    ) : (
                      <span className="border border-white/15 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                        Void
                      </span>
                    )}
                  </div>

                  <dl className="grid grid-cols-2 gap-px border-y border-white/10 bg-white/10">
                    <div className="bg-ink p-4">
                      <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Seat</dt>
                      <dd className="mt-1 font-display text-xl text-bone">{entry.seatNumber}</dd>
                    </div>
                    <div className="bg-ink p-4">
                      <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Code</dt>
                      <dd className="mt-1.5 font-mono text-[10px] tracking-[0.06em] text-bone">
                        {entry.ticket.ticket_code}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-auto flex items-end justify-between gap-3 p-5">
                    <div>
                      <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                        {entry.event ? formatEventDate(entry.event.event_date) : "Date to be announced"}
                      </p>
                      <Link
                        href={`/tickets/${entry.ticket.qr_token}`}
                        className="mt-3 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-blood transition-colors hover:text-bone"
                      >
                        Open pass <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </div>
                    <a
                      href={`/api/tickets/${entry.ticket.qr_token}/pdf`}
                      className="inline-flex h-10 w-10 items-center justify-center border border-white/15 text-bone/70 transition-colors hover:border-blood hover:text-bone"
                      aria-label={`Download PDF pass for ${entry.attendee.full_name}`}
                    >
                      <Download className="h-4 w-4" aria-hidden />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>

          <p className="mt-8 font-mono text-[9px] uppercase leading-relaxed tracking-[0.16em] text-ash">
            Passes are non-transferable. If your plans change, contact the organiser before
            attempting to pass a ticket on.
          </p>
        </>
      )}
    </div>
  );
}
