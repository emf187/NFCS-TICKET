import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { TicketTypeManager } from "@/components/ticket-type-manager";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EventRecord, OrderRecord, TicketTypeAvailability, TicketTypeRecord } from "@/lib/types";

export default async function AdminTicketsPage() {
  await requireAdmin("/admin/tickets");
  const admin = createAdminClient();
  if (!admin) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6 text-sm text-bone/70">
        Supabase is not configured. Add the environment keys and run the migrations.
      </div>
    );
  }

  const slug = process.env.NEXT_PUBLIC_EVENT_SLUG || "art-fiesta-at-10";
  const { data: event } = await admin
    .from("events")
    .select("*")
    .eq("slug", slug)
    .maybeSingle<EventRecord>();

  if (!event) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6 text-sm text-bone/70">
        No event exists with the slug <code className="text-bone">{slug}</code>. Run the migration
        seed or create the event row.
      </div>
    );
  }

  const [{ data: types }, { data: orders }] = await Promise.all([
    admin
      .from("ticket_types")
      .select("*")
      .eq("event_id", event.id)
      .order("sort_order", { ascending: true })
      .order("price_kobo", { ascending: true })
      .returns<TicketTypeRecord[]>(),
    admin
      .from("orders")
      .select("ticket_type_id, quantity, status")
      .eq("event_id", event.id)
      .in("status", ["pending", "partially_paid", "paid"])
      .returns<Pick<OrderRecord, "ticket_type_id" | "quantity" | "status">[]>(),
  ]);

  const committed = new Map<string, number>();
  for (const order of orders ?? []) {
    committed.set(
      order.ticket_type_id,
      (committed.get(order.ticket_type_id) ?? 0) + Number(order.quantity),
    );
  }

  const typesWithAvailability: TicketTypeAvailability[] = (types ?? []).map((type) => {
    const sold = committed.get(type.id) ?? 0;
    return {
      ...type,
      sold,
      remaining: Math.max(0, Math.min(type.capacity - sold, type.capacity)),
    };
  });

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">Admissions</p>
          <h1 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.9] text-bone">
            TICKET CATEGORIES.
          </h1>
          <p className="mt-3 text-sm text-bone/50">
            {event.name} · {event.status === "published" ? "Published" : `Status: ${event.status}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/#tickets" target="_blank" className="btn-ghost !px-4 !py-3">
            Public page <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          <Link href="/admin/settings" className="btn-ghost !px-4 !py-3">
            Event settings
          </Link>
        </div>
      </header>

      {event.status !== "published" ? (
        <p className="mt-5 border-l-2 border-blood bg-blood/[0.05] px-4 py-3 text-[12px] leading-relaxed text-bone/70">
          The event is <strong>{event.status}</strong>, so the public site is not selling tickets
          regardless of category status. Publish it from{" "}
          <Link href="/admin/settings" className="text-bone underline decoration-blood underline-offset-4">
            Settings
          </Link>
          .
        </p>
      ) : null}

      <div className="mt-7">
        <TicketTypeManager
          event={{
            capacity: event.capacity,
            installmentsEnabled: event.installments_enabled,
          }}
          types={typesWithAvailability}
        />
      </div>
    </div>
  );
}
