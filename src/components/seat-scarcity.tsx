import Link from "next/link";
import { ArrowUpRight, Flame } from "lucide-react";

export function SeatScarcity({
  capacity,
  remaining,
  hasTickets,
}: {
  capacity: number;
  remaining: number;
  hasTickets: boolean;
}) {
  if (!hasTickets) return null;

  const seats = Math.max(0, Math.min(capacity, remaining));
  const claimed = Math.max(0, capacity - seats);
  const ratio = capacity > 0 ? claimed / capacity : 0;
  const soldOut = seats === 0;
  const low = !soldOut && seats <= Math.max(20, Math.round(capacity * 0.12));

  return (
    <section
      aria-label="Seat availability"
      className={`border-b border-white/10 ${soldOut ? "bg-ink" : "bg-coal/30"}`}
    >
      <div className="page-shell grid gap-5 py-5 lg:grid-cols-12 lg:items-center lg:gap-8">
        <div className="flex items-center gap-4 lg:col-span-6">
          <p
            className={`font-display leading-none ${soldOut ? "text-[clamp(1.9rem,3.4vw,2.6rem)] text-ash" : "text-[clamp(2rem,4vw,3rem)] text-bone"}`}
          >
            {soldOut ? "HOUSE FULL" : seats}
          </p>
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
              {soldOut ? "Every seat is taken" : seats === capacity ? "The house is open" : "Seats left in the house"}
            </p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
              {soldOut
                ? "No further admission will be sold"
                : `${capacity} seats · ${claimed} claimed`}
            </p>
          </div>
          {low ? (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 border border-blood/50 bg-blood/[0.06] px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-blood lg:ml-0">
              <Flame className="h-3 w-3" aria-hidden />
              Almost gone
            </span>
          ) : null}
        </div>

        <div className="lg:col-span-4">
          <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
            <span>{soldOut ? "Closed" : low ? "Final seats" : "Claimed"}</span>
            <span className={low ? "text-blood" : "text-bone/60"}>
              {Math.round(ratio * 100)}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Seats claimed"
            aria-valuemin={0}
            aria-valuemax={capacity}
            aria-valuenow={claimed}
            className="mt-2 h-1 w-full overflow-hidden bg-white/10"
          >
            <div
              className={`h-full ${soldOut ? "bg-ash" : low ? "bg-blood" : "bg-bone/55"}`}
              style={{ width: `${Math.max(ratio * 100, claimed > 0 ? 2 : 0)}%` }}
            />
          </div>
        </div>

        <div className="lg:col-span-2 lg:text-right">
          {soldOut ? (
            <span className="inline-flex items-center border border-white/15 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ash">
              Admissions closed
            </span>
          ) : (
            <Link
              href="/#tickets"
              className="inline-flex items-center gap-2 border border-blood/50 bg-blood/[0.06] px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-blood transition-colors hover:border-blood hover:text-bone"
            >
              Take a seat
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
