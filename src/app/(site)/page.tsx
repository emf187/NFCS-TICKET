import type { Metadata } from "next";
import { Hero } from "@/components/hero";
import { Marquee } from "@/components/marquee";
import { EventDetails } from "@/components/event-details";
import { SeatScarcity } from "@/components/seat-scarcity";
import { AboutSection } from "@/components/about-section";
import { FeatureSection } from "@/components/feature-section";
import { ExperienceSection } from "@/components/experience-section";
import { ScheduleSection } from "@/components/schedule-section";
import { ArchiveSection } from "@/components/archive-section";
import { TrailerSection } from "@/components/trailer-section";
import { TicketsSection } from "@/components/tickets-section";
import { formatEventBadge, formatEventDay, formatEventYear } from "@/lib/dates";
import { getPublicEventData } from "@/lib/event";

export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  const { event } = await getPublicEventData();
  const city = event.city?.trim() || "Warri";
  const date = formatEventDay(event.event_date, event.timezone);
  const description = `Inspiring through art. Ten years of art, sound and performance — ${event.capacity} seats, ${city}. The main play: OFUGAGA. ${date}.`;

  return {
    title: { absolute: "ART FIESTA AT 10 — Inspiring through art." },
    description,
    alternates: { canonical: "/" },
  };
}

export default async function HomePage() {
  const { event, content, ticketTypes, seatsRemaining } = await getPublicEventData();
  const eventYear = formatEventYear(event.event_date, event.timezone);

  return (
    <>
      <Hero
        hero={content.hero}
        feature={content.feature}
        event={event}
        seatsRemaining={seatsRemaining}
        hasTickets={ticketTypes.length > 0}
        hasPaymentWindows={content.tickets.paymentWindows.length > 0}
      />
      <EventDetails event={event} />
      <SeatScarcity
        capacity={event.capacity}
        remaining={seatsRemaining}
        hasTickets={ticketTypes.length > 0}
      />
      <Marquee
        text={`Art · Sound · Performance · Ten years · Inspiring through art · ${formatEventBadge(
          event.event_date,
          event.timezone,
        )} · ${event.city}`}
      />
      <AboutSection
        content={content.about}
        city={event.city}
        capacity={event.capacity}
        year={eventYear}
      />
      <FeatureSection content={content.feature} event={event} />
      <ExperienceSection content={content.experience} />
      <ScheduleSection content={content.schedule} />
      <ArchiveSection content={content.archive} />
      <TrailerSection content={content.trailer} />
      <TicketsSection
        content={content.tickets}
        event={event}
        ticketTypes={ticketTypes}
        seatsRemaining={seatsRemaining}
        contactEmail={content.contact.email}
      />
    </>
  );
}
