import { CalendarDays, Clock3, MapPin, Navigation } from "lucide-react";
import { formatDateLong, formatEventTime } from "@/lib/dates";
import { addressLabel, directionsUrl, venueLabel } from "@/lib/event-display";
import type { EventRecord } from "@/lib/types";

export function EventDetails({ event }: { event: EventRecord }) {
  const directions = directionsUrl(event);

  const items = [
    {
      icon: CalendarDays,
      label: "The date",
      value: formatDateLong(event.event_date),
    },
    {
      icon: Clock3,
      label: "The time",
      value: formatEventTime(event.event_date, event.timezone),
    },
    {
      icon: MapPin,
      label: "The venue",
      value: venueLabel(event),
    },
    {
      icon: Navigation,
      label: "The address",
      value: addressLabel(event),
    },
  ];

  return (
    <section id="details" aria-labelledby="details-title" className="border-b border-white/10 bg-ink">
      <div className="page-shell">
        <div className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
          <h2
            id="details-title"
            className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood"
          >
            Where &amp; when
          </h2>
          {directions ? (
            <a
              href={directions}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-ash transition-colors hover:text-bone"
            >
              Open directions
              <Navigation className="h-3 w-3" aria-hidden />
            </a>
          ) : null}
        </div>

        <dl className="grid gap-px border-t border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="bg-ink py-6 pr-6 sm:py-7">
                <dt className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.22em] text-ash">
                  <Icon className="h-3.5 w-3.5 text-blood" aria-hidden />
                  {item.label}
                </dt>
                <dd className="mt-3 font-display text-[clamp(1.15rem,2.2vw,1.55rem)] leading-[1.15] text-bone">
                  {item.value}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}
