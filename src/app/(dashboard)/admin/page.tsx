import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Clock,
  QrCode,
  ScanLine,
  Ticket as TicketIcon,
  Users,
} from "lucide-react";
import { OrderStatusBadge } from "@/components/status-badge";
import { requireAdmin } from "@/lib/auth";
import { formatDateShort, formatDateTime, formatEventDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderRecord, ProfileRecord, TicketTypeRecord } from "@/lib/types";

interface Metrics {
  gross_paid_kobo: number;
  refunded_kobo: number;
  outstanding_kobo: number;
  refund_due_kobo: number;
  orders_total: number;
  orders_pending: number;
  orders_partially_paid: number;
  orders_paid: number;
  orders_closed: number;
  orders_refunded: number;
  tickets_issued: number;
  tickets_sold: number;
  tickets_checked_in: number;
  regular_tickets_sold: number;
  premium_tickets_sold: number;
  full_payments: number;
  partial_payments: number;
  registered_attendees: number;
  failed_payments: number;
  pending_payments: number;
  seats_sold: number;
  seats_available: number;
  seats_reserved: number;
  installments_overdue: number;
  webhook_failures: number;
  email_failures: number;
}

const EMPTY: Metrics = {
  gross_paid_kobo: 0,
  refunded_kobo: 0,
  outstanding_kobo: 0,
  refund_due_kobo: 0,
  orders_total: 0,
  orders_pending: 0,
  orders_partially_paid: 0,
  orders_paid: 0,
  orders_closed: 0,
  orders_refunded: 0,
  tickets_issued: 0,
  tickets_sold: 0,
  tickets_checked_in: 0,
  regular_tickets_sold: 0,
  premium_tickets_sold: 0,
  full_payments: 0,
  partial_payments: 0,
  registered_attendees: 0,
  failed_payments: 0,
  pending_payments: 0,
  seats_sold: 0,
  seats_available: 0,
  seats_reserved: 0,
  installments_overdue: 0,
  webhook_failures: 0,
  email_failures: 0,
};

export default async function AdminOverviewPage() {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-blood">Not configured</p>
        <p className="mt-3 text-sm leading-relaxed text-bone/70">
          Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to the environment, then run
          the migrations in <code className="text-bone">supabase/migrations</code>.
        </p>
      </div>
    );
  }

  const [{ data: event }, metricsResult, ordersResult, doorStatsResult] = await Promise.all([
    admin.from("events").select("*").eq("slug", process.env.NEXT_PUBLIC_EVENT_SLUG || "art-fiesta-at-10").maybeSingle(),
    admin.rpc("admin_dashboard_metrics"),
    admin
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(7)
      .returns<OrderRecord[]>(),
    admin.rpc("event_door_stats", { p_event_id: null }),
  ]);

  const doorStats = doorStatsResult.data as { seatsLeft?: number } | null;

  const metrics: Metrics = { ...EMPTY, ...((metricsResult.data as Partial<Metrics> | null) ?? {}) };
  const recent = ordersResult.data ?? [];
  const typeIds = [...new Set(recent.map((order) => order.ticket_type_id))];
  const userIds = [...new Set(recent.map((order) => order.user_id))];
  const [{ data: types }, { data: profiles }] = await Promise.all([
    typeIds.length
      ? admin.from("ticket_types").select("*").in("id", typeIds).returns<TicketTypeRecord[]>()
      : Promise.resolve({ data: [] as TicketTypeRecord[] }),
    userIds.length
      ? admin
          .from("profiles")
          .select("id, full_name, email")
          .in("id", userIds)
          .returns<Pick<ProfileRecord, "id" | "full_name" | "email">[]>()
      : Promise.resolve({ data: [] as Pick<ProfileRecord, "id" | "full_name" | "email">[] }),
  ]);
  const typeMap = new Map((types ?? []).map((type) => [type.id, type.name]));
  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const netRevenue = metrics.gross_paid_kobo - metrics.refunded_kobo;

  const primary = [
    {
      label: "Net collected",
      value: formatMoney(netRevenue),
      note: `${formatMoney(metrics.refunded_kobo)} refunded`,
      icon: Banknote,
    },
    {
      label: "Paid orders",
      value: String(metrics.orders_paid),
      note: `${metrics.orders_partially_paid} part paid · ${metrics.orders_pending} awaiting`,
      icon: CheckCircle2,
    },
    {
      label: "Passes issued",
      value: String(metrics.tickets_issued),
      note: `${metrics.tickets_checked_in} admitted · ${doorStats?.seatsLeft ?? "—"} seats left`,
      icon: TicketIcon,
    },
    {
      label: "Seats available",
      value: String(metrics.seats_available),
      note: `${metrics.seats_reserved} held · ${metrics.seats_sold} sold`,
      icon: Users,
    },
  ];

  const secondary = [
    { label: "Outstanding", value: formatMoney(metrics.outstanding_kobo), href: "/admin/orders?status=partially_paid" },
    { label: "Refunds due", value: formatMoney(metrics.refund_due_kobo), href: "/admin/orders" },
    { label: "Overdue plans", value: String(metrics.installments_overdue), href: "/admin/orders?status=partially_paid" },
    { label: "Closed orders", value: String(metrics.orders_closed), href: "/admin/orders?status=cancelled" },
  ];

  const alerts = [
    metrics.refund_due_kobo > 0
      ? {
          tone: "blood",
          text: `${formatMoney(metrics.refund_due_kobo)} is owed to attendees on closed or downgraded orders.`,
        }
      : null,
    metrics.webhook_failures > 0
      ? {
          tone: "blood",
          text: `${metrics.webhook_failures} Paystack webhook${metrics.webhook_failures === 1 ? "" : "s"} failed processing. Check webhook_events.`,
        }
      : null,
    metrics.email_failures > 0
      ? {
          tone: "amber",
          text: `${metrics.email_failures} email${metrics.email_failures === 1 ? "" : "s"} failed in the last 7 days. Check Resend and email_logs.`,
        }
      : null,
    metrics.installments_overdue > 0
      ? {
          tone: "amber",
          text: `${metrics.installments_overdue} installment${metrics.installments_overdue === 1 ? " is" : "s are"} overdue. Send reminders or review the plans.`,
        }
      : null,
  ].filter(Boolean) as { tone: string; text: string }[];

  const seatsConfigured = metrics.seats_available + metrics.seats_sold + metrics.seats_reserved > 0;
  const noCategories = metrics.orders_total === 0;

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">Overview</p>
          <h1 className="display mt-3 text-[clamp(2.4rem,5.5vw,4.4rem)] leading-[0.9] text-bone">
            THE STATE OF THE HOUSE.
          </h1>
          <p className="mt-3 text-sm text-bone/50">
            {event?.name ?? "ART FIESTA AT 10"}
            {event ? ` · ${formatEventDate(event.event_date)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/orders" className="btn-primary !px-4 !py-3">
            Orders <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          <Link href="/scan" className="btn-ghost !px-4 !py-3">
            <ScanLine className="h-3.5 w-3.5" aria-hidden /> Scanner
          </Link>
        </div>
      </header>

      {alerts.length > 0 ? (
        <div className="mt-6 space-y-2">
          {alerts.map((alert, index) => (
            <div
              key={index}
              className={`flex items-start gap-3 border p-3.5 ${
                alert.tone === "blood"
                  ? "border-blood/45 bg-blood/[0.06]"
                  : "border-amber-500/30 bg-amber-500/[0.04]"
              }`}
            >
              <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${alert.tone === "blood" ? "text-blood" : "text-amber-400"}`} aria-hidden />
              <p className="text-[12px] leading-relaxed text-bone/75">{alert.text}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-6 grid gap-px border border-white/10 bg-white/10 sm:grid-cols-2 xl:grid-cols-4">
        {primary.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="bg-ink p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ash">{stat.label}</p>
                <Icon className="h-4 w-4 text-blood/70" aria-hidden />
              </div>
              <p className="mt-3 font-display text-[clamp(1.9rem,3.2vw,2.7rem)] leading-none text-bone">
                {stat.value}
              </p>
              <p className="mt-2 text-[10px] leading-relaxed text-ash">{stat.note}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {secondary.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="flex items-center justify-between gap-3 border border-white/10 px-4 py-3 transition-colors hover:border-blood/40"
          >
            <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">{stat.label}</span>
            <span className="font-display text-lg text-bone">{stat.value}</span>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-px border border-white/10 bg-white/10 grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Registered attendees", value: String(metrics.registered_attendees) },
          { label: "Tickets sold", value: String(metrics.tickets_sold) },
          { label: "Regular sold", value: String(metrics.regular_tickets_sold) },
          { label: "Premium sold", value: String(metrics.premium_tickets_sold) },
          { label: "Full payments", value: String(metrics.full_payments) },
          { label: "Partial payments", value: String(metrics.partial_payments) },
          { label: "Failed payments", value: String(metrics.failed_payments) },
          { label: "Checked in", value: String(metrics.tickets_checked_in) },
        ].map((item) => (
          <div key={item.label} className="bg-ink px-4 py-3.5">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">{item.label}</p>
            <p className="mt-2 font-display text-xl leading-none text-bone">{item.value}</p>
          </div>
        ))}
      </div>

      {!seatsConfigured || noCategories ? (
        <div className="mt-6 border border-white/12 bg-coal/30 p-6">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-blood">
            Setup checklist
          </p>
          <ol className="mt-4 space-y-3 text-sm text-bone/65">
            <li className="flex gap-3">
              <span className="font-mono text-[10px] text-blood">01</span>
              Review the seeded Regular and Premium prices, installment totals and schedules in{" "}
              <Link href="/admin/tickets" className="text-bone underline decoration-blood underline-offset-4">
                Categories
              </Link>{" "}
              and adjust them if needed.
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-[10px] text-blood">02</span>
              Confirm the event date, venue and installment rules in{" "}
              <Link href="/admin/settings" className="text-bone underline decoration-blood underline-offset-4">
                Settings
              </Link>
              . Publish the event.
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-[10px] text-blood">03</span>
              Add your hero video, trailer and archive in{" "}
              <Link href="/admin/content" className="text-bone underline decoration-blood underline-offset-4">
                Site content
              </Link>
              .
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-[10px] text-blood">04</span>
              Run a Paystack test-mode purchase end to end, then repeat in live mode.
            </li>
          </ol>
          {!seatsConfigured ? (
            <p className="mt-4 border-l-2 border-blood bg-blood/[0.05] px-3 py-2 text-[11px] leading-relaxed text-ash">
              No seats are generated for this event. If you created it outside the migrations, run{" "}
              <code className="text-bone">select generate_event_seats(&apos;EVENT_ID&apos;, 500);</code>{" "}
              in the SQL editor.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-8 flex items-end justify-between gap-4 border-b border-white/10 pb-3">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-bone/70">Recent orders</h2>
        <Link href="/admin/orders" className="link-quiet font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70">
          All orders <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {recent.length === 0 ? (
        <p className="mt-4 border border-dashed border-white/12 p-6 text-center text-[12px] text-ash">
          No orders yet. The first real purchase will appear here.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto border border-white/10">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/10 bg-coal/40 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                <th scope="col" className="px-4 py-3 font-normal">Reference</th>
                <th scope="col" className="px-4 py-3 font-normal">Attendee</th>
                <th scope="col" className="px-4 py-3 font-normal">Category</th>
                <th scope="col" className="px-4 py-3 font-normal">Paid</th>
                <th scope="col" className="px-4 py-3 font-normal">Status</th>
                <th scope="col" className="px-4 py-3 font-normal">Created</th>
                <th scope="col" className="px-4 py-3 text-right font-normal">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-[12px]">
              {recent.map((order) => {
                const profile = profileMap.get(order.user_id);
                return (
                  <tr key={order.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono text-[10px] text-bone/80">{order.reference}</td>
                    <td className="px-4 py-3">
                      <span className="block text-bone/80">{profile?.full_name || "—"}</span>
                      <span className="block text-[10px] text-ash">{profile?.email}</span>
                    </td>
                    <td className="px-4 py-3 text-bone/65">{typeMap.get(order.ticket_type_id) ?? "—"}</td>
                    <td className="px-4 py-3 font-mono text-[10px] text-bone/75">
                      {formatMoney(order.amount_paid_kobo)}
                      <span className="text-ash"> / {formatMoney(order.total_amount_kobo)}</span>
                    </td>
                    <td className="px-4 py-3"><OrderStatusBadge status={order.status} /></td>
                    <td className="px-4 py-3 text-[10px] text-ash">
                      {formatDateShort(order.created_at)}
                      <span className="block text-ash-dark">{formatDateTime(order.created_at).split(", ")[1] ?? ""}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center border border-white/15 text-bone/60 transition-colors hover:border-blood hover:text-bone"
                        aria-label={`Open ${order.reference}`}
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/admin/claims", title: "Payment claims", text: "Confirm Paystack window payments and issue QR passes.", icon: QrCode },
          { href: "/admin/content", title: "Site content", text: "Hero video, trailer, OFUGAGA, payment links and the archive.", icon: Clock },
          { href: "/admin/tickets", title: "Categories", text: "Create and price admissions. No code changes.", icon: TicketIcon },
          { href: "/scan", title: "Door scanner", text: "Admit passes. Repeat scans are flagged.", icon: ScanLine },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group border border-white/10 p-5 transition-colors hover:border-blood/40"
            >
              <Icon className="h-4 w-4 text-blood" aria-hidden />
              <p className="mt-3 font-display text-lg text-bone">{item.title}</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ash">{item.text}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
