import type { EventRecord } from "@/lib/types";

type EventPlace = Pick<EventRecord, "venue" | "address" | "city">;

function clean(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

/** Venue name only. Blank is announced honestly, never filled with a guess. */
export function venueLabel(event: EventPlace): string {
  return clean(event.venue) || "Venue to be announced";
}

/** Street address and city, ready for a pass or details panel. */
export function addressLabel(event: EventPlace): string {
  const address = clean(event.address);
  if (!address) return "Address to be announced";
  return [address, clean(event.city)].filter(Boolean).join(", ");
}

/** One-line location used in headers and footer, e.g. "The Hall · Lagos". */
export function locationLabel(event: EventPlace): string {
  const parts = [clean(event.venue), clean(event.city)].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Location to be announced";
}

/** Google Maps search URL for the configured venue. Null until a venue or address exists. */
export function directionsUrl(event: EventPlace): string | null {
  const venue = clean(event.venue);
  const address = clean(event.address);
  if (!venue && !address) return null;
  const query = [venue, address, clean(event.city)].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
