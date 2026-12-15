import Link from "next/link";
import { ArrowUpRight, Database, ExternalLink } from "lucide-react";
import { EventSettingsForm } from "@/components/event-settings-form";
import { requireAdmin } from "@/lib/auth";
import { getEventRecord } from "@/lib/event";
import { createAdminClient } from "@/lib/supabase/admin";

function toLagosInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return parts.replace(" ", "T");
}

export default async function AdminSettingsPage() {
  await requireAdmin("/admin/settings");
  const event = await getEventRecord().catch(() => null);

  if (!event) {
    return (
      <div>
        <header className="border-b border-white/10 pb-7">
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">Settings</p>
          <h1 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.9] text-bone">
            THE EVENT FILE.
          </h1>
        </header>
        <div className="mt-6 border border-blood/40 bg-blood/[0.05] p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-blood">
            No event found
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-bone/70">
            Supabase is either not configured or the seeded event has not been created. Apply the
            migrations in <code className="text-bone">supabase/migrations</code> in order, then
            reload this page. The seed includes the event, 500 seats and the editorial content.
          </p>
          <p className="mt-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
            <Database className="h-3.5 w-3.5 text-blood" aria-hidden />
            Expected slug: {process.env.NEXT_PUBLIC_EVENT_SLUG || "art-fiesta-at-10"}
          </p>
        </div>
      </div>
    );
  }

  const admin = createAdminClient();
  const [{ count: seatsGenerated }, { count: categoryCount }] = admin
    ? await Promise.all([
        admin.from("seats").select("id", { count: "exact", head: true }).eq("event_id", event.id),
        admin
          .from("ticket_types")
          .select("id", { count: "exact", head: true })
          .eq("event_id", event.id),
      ])
    : [{ count: 0 }, { count: 0 }];

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">Settings</p>
          <h1 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.9] text-bone">
            THE EVENT FILE.
          </h1>
          <p className="mt-3 text-sm text-bone/50">
            Timing, capacity, installment rules and the public status. Prices live under Categories.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/tickets" className="btn-ghost !px-4 !py-3">
            {categoryCount ?? 0} categories
          </Link>
          <Link href="/" target="_blank" className="btn-ghost !px-4 !py-3">
            View site <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </header>

      <div className="mt-7">
        <EventSettingsForm
          status={event.status}
          seatsGenerated={seatsGenerated ?? 0}
          initial={{
            name: event.name,
            eventDate: toLagosInput(event.event_date),
            venue: event.venue ?? "",
            address: event.address ?? "",
            city: event.city ?? "Warri, Delta State",
            description: event.description ?? "",
            capacity: event.capacity,
            installmentsEnabled: event.installments_enabled,
            initialPercent: Number(event.installment_initial_percent),
            installmentCount: event.installment_count,
            intervalDays: event.installment_interval_days,
            finalDueDaysBefore: event.installment_final_due_days_before,
            graceDays: event.installment_grace_days,
            reservationMinutes: event.reservation_minutes,
            latePolicy: event.late_policy ?? "",
          }}
        />
      </div>

      <div className="mt-8 flex flex-col gap-3 border-t border-white/10 pt-5 text-[11px] leading-relaxed text-ash sm:flex-row sm:items-center sm:justify-between">
        <p>
          Database row <code className="text-bone/70">{event.id}</code> · slug{" "}
          <code className="text-bone/70">{event.slug}</code> · timezone {event.timezone}
        </p>
        <Link
          href="/admin/content"
          className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70 underline decoration-blood underline-offset-4 hover:text-bone"
        >
          Edit site content <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
