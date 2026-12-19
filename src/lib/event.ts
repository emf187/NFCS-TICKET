import "server-only";

import { env, isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { defaultContent, fallbackEvent, mergeContent } from "@/lib/content";
import type {
  EventRecord,
  PublicEventData,
  TicketTypeAvailability,
  TicketTypeRecord,
} from "@/lib/types";

const EVENT_SLUG = env.eventSlug;

export async function getEventRecord(): Promise<EventRecord | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("events")
    .select("*")
    .eq("slug", EVENT_SLUG)
    .maybeSingle<EventRecord>();
  if (error || !data) return null;
  return data;
}

export async function getPublicEventData(): Promise<PublicEventData> {
  const admin = createAdminClient();

  if (!admin || !isSupabaseConfigured) {
    return {
      event: fallbackEvent as unknown as EventRecord,
      content: defaultContent,
      ticketTypes: [],
      seatsRemaining: fallbackEvent.capacity,
      configured: false,
    };
  }

  const { data: event } = await admin
    .from("events")
    .select("*")
    .eq("slug", EVENT_SLUG)
    .maybeSingle<EventRecord>();

  if (!event || event.status !== "published") {
    return {
      event: (event as EventRecord | null) ?? (fallbackEvent as unknown as EventRecord),
      content: mergeContent(event?.content),
      ticketTypes: [],
      seatsRemaining: 0,
      configured: true,
    };
  }

  const [
    { data: types },
    { data: orders },
    { count: availableSeats },
    { count: totalSeats },
  ] = await Promise.all([
    admin
      .from("ticket_types")
      .select("*")
      .eq("event_id", event.id)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("price_kobo", { ascending: true })
      .returns<TicketTypeRecord[]>(),
    admin
      .from("orders")
      .select("ticket_type_id, quantity, status")
      .eq("event_id", event.id)
      .in("status", ["pending", "partially_paid", "paid"]),
    admin
      .from("seats")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .eq("status", "available"),
    admin
      .from("seats")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id),
  ]);

  const soldByType = new Map<string, number>();
  for (const order of orders ?? []) {
    const key = order.ticket_type_id as string;
    soldByType.set(key, (soldByType.get(key) ?? 0) + Number(order.quantity));
  }

  const committedSeats = (orders ?? []).reduce(
    (sum, order) => sum + Number(order.quantity),
    0,
  );
  const seatsRemaining =
    totalSeats && totalSeats > 0
      ? Math.max(0, availableSeats ?? 0)
      : Math.max(0, event.capacity - committedSeats);

  // The house has one shared pool of seats. Show the smaller of the
  // category's own remaining allocation and the seats left in the venue.
  const ticketTypes: TicketTypeAvailability[] = (types ?? []).map((type) => {
    const sold = soldByType.get(type.id) ?? 0;
    const remaining = Math.max(
      0,
      Math.min(type.capacity - sold, type.capacity, seatsRemaining),
    );
    return { ...type, sold, remaining };
  });

  return {
    event,
    content: mergeContent(event.content),
    ticketTypes,
    seatsRemaining,
    configured: true,
  };
}

export async function getTicketTypeForCheckout(ticketTypeId: string): Promise<{
  event: EventRecord;
  ticketType: TicketTypeRecord;
  remaining: number;
} | null> {
  const admin = createAdminClient();
  if (!admin) return null;

  const { data: ticketType } = await admin
    .from("ticket_types")
    .select("*")
    .eq("id", ticketTypeId)
    .eq("is_active", true)
    .maybeSingle<TicketTypeRecord>();
  if (!ticketType) return null;

  const { data: event } = await admin
    .from("events")
    .select("*")
    .eq("id", ticketType.event_id)
    .eq("status", "published")
    .maybeSingle<EventRecord>();
  if (!event) return null;

  const [{ data: orders }, { count: availableSeats }] = await Promise.all([
    admin
      .from("orders")
      .select("quantity")
      .eq("ticket_type_id", ticketType.id)
      .in("status", ["pending", "partially_paid", "paid"]),
    admin
      .from("seats")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .eq("status", "available"),
  ]);
  const committed = (orders ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
  const categoryRemaining = Math.max(0, Math.min(ticketType.capacity, ticketType.capacity - committed));
  const houseRemaining = Math.max(0, availableSeats ?? 0);
  const remaining = Math.min(categoryRemaining, houseRemaining);

  return { event, ticketType, remaining };
}
