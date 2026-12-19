import Link from "next/link";
import { ArrowUpRight, Download, Search } from "lucide-react";
import { OrderStatusBadge } from "@/components/status-badge";
import { requireAdmin } from "@/lib/auth";
import { formatDateShort } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderRecord, ProfileRecord, TicketTypeRecord } from "@/lib/types";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "paid", label: "Paid" },
  { key: "partially_paid", label: "Part paid" },
  { key: "pending", label: "Awaiting" },
  { key: "closed", label: "Closed" },
  { key: "refunded", label: "Refunded" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  await requireAdmin("/admin/orders");
  const admin = createAdminClient();
  if (!admin) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6 text-sm text-bone/70">
        Supabase is not configured.
      </div>
    );
  }

  const params = await searchParams;
  const status = (FILTERS.find((filter) => filter.key === params.status)?.key ?? "all") as FilterKey;
  const q = (params.q ?? "").trim().slice(0, 80);

  let query = admin
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (status === "closed") {
    query = query.in("status", ["cancelled", "expired"]);
  } else if (status !== "all") {
    query = query.eq("status", status);
  }
  if (q) {
    const safe = q.replace(/[%_,()]/g, "").trim();
    const pattern = `%${safe}%`;
    const [{ data: matchedProfiles }, { data: matchedAttendees }] = await Promise.all([
      admin
        .from("profiles")
        .select("id")
        .or(`email.ilike.${pattern},full_name.ilike.${pattern},attendee_id.ilike.${pattern}`)
        .limit(100),
      admin
        .from("attendees")
        .select("order_id")
        .or(`full_name.ilike.${pattern},email.ilike.${pattern}`)
        .limit(200),
    ]);
    const profileIds = [...new Set((matchedProfiles ?? []).map((row) => row.id as string))];
    const attendeeOrderIds = [
      ...new Set((matchedAttendees ?? []).map((row) => row.order_id as string)),
    ];
    const parts = [`reference.ilike.${pattern}`];
    if (profileIds.length) parts.push(`user_id.in.(${profileIds.join(",")})`);
    if (attendeeOrderIds.length) parts.push(`id.in.(${attendeeOrderIds.join(",")})`);
    query = query.or(parts.join(","));
  }

  const { data: orders } = await query.returns<OrderRecord[]>();
  const rows = orders ?? [];
  const typeIds = [...new Set(rows.map((order) => order.ticket_type_id))];
  const userIds = [...new Set(rows.map((order) => order.user_id))];

  const [{ data: types }, { data: profiles }] = await Promise.all([
    typeIds.length
      ? admin.from("ticket_types").select("*").in("id", typeIds).returns<TicketTypeRecord[]>()
      : Promise.resolve({ data: [] as TicketTypeRecord[] }),
    userIds.length
      ? admin
          .from("profiles")
          .select("id, full_name, email, attendee_id")
          .in("id", userIds)
          .returns<Pick<ProfileRecord, "id" | "full_name" | "email" | "attendee_id">[]>()
      : Promise.resolve({ data: [] as Pick<ProfileRecord, "id" | "full_name" | "email" | "attendee_id">[] }),
  ]);
  const typeMap = new Map((types ?? []).map((type) => [type.id, type.name]));
  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const totalPaid = rows.reduce((sum, order) => sum + order.amount_paid_kobo, 0);
  const totalOutstanding = rows.reduce(
    (sum, order) =>
      sum +
      (["pending", "partially_paid"].includes(order.status)
        ? Math.max(0, order.total_amount_kobo - order.amount_paid_kobo)
        : 0),
    0,
  );

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">Book of the house</p>
          <h1 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.9] text-bone">
            ORDERS.
          </h1>
          <p className="mt-3 text-sm text-bone/50">
            {rows.length} shown · {formatMoney(totalPaid)} collected ·{" "}
            {formatMoney(totalOutstanding)} outstanding
          </p>
        </div>
        <a
          href={`/api/admin/orders/export?status=${status}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
          className="btn-ghost !px-4 !py-3"
        >
          <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
        </a>
      </header>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          {FILTERS.map((filter) => {
            const href = `/admin/orders${filter.key === "all" ? "" : `?status=${filter.key}`}${q ? `${filter.key === "all" ? "?" : "&"}q=${encodeURIComponent(q)}` : ""}`;
            return (
              <Link
                key={filter.key}
                href={href}
                className={`shrink-0 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] transition-colors ${
                  status === filter.key
                    ? "bg-bone text-ink"
                    : "text-ash hover:bg-white/5 hover:text-bone"
                }`}
              >
                {filter.label}
              </Link>
            );
          })}
        </div>

        <form action="/admin/orders" className="flex items-center gap-2">
          {status !== "all" ? <input type="hidden" name="status" value={status} /> : null}
          <label htmlFor="order-search" className="sr-only">
            Search by reference, attendee name or email
          </label>
          <div className="relative flex-1 lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ash" aria-hidden />
            <input
              id="order-search"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Reference, name or email…"
              className="field !py-2.5 pl-9 font-mono text-[12px]"
            />
          </div>
          <button type="submit" className="border border-white/15 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-bone/70 transition-colors hover:border-blood hover:text-bone">
            Find
          </button>
        </form>
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 border border-dashed border-white/15 p-8 text-center text-[12px] text-ash">
          No orders match that filter. Real transactions appear here as soon as they are created —
          nothing is seeded.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto border border-white/10">
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/10 bg-coal/40 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                <th scope="col" className="px-4 py-3 font-normal">Reference</th>
                <th scope="col" className="px-4 py-3 font-normal">Buyer</th>
                <th scope="col" className="px-4 py-3 font-normal">Category</th>
                <th scope="col" className="px-4 py-3 font-normal">Seats</th>
                <th scope="col" className="px-4 py-3 font-normal">Paid / Total</th>
                <th scope="col" className="px-4 py-3 font-normal">Outstanding</th>
                <th scope="col" className="px-4 py-3 font-normal">Plan</th>
                <th scope="col" className="px-4 py-3 font-normal">Status</th>
                <th scope="col" className="px-4 py-3 font-normal">Created</th>
                <th scope="col" className="px-4 py-3 text-right font-normal">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-[12px]">
              {rows.map((order) => {
                const profile = profileMap.get(order.user_id);
                const outstanding = Math.max(0, order.total_amount_kobo - order.amount_paid_kobo);
                return (
                  <tr key={order.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono text-[10px] text-bone/80">{order.reference}</td>
                    <td className="px-4 py-3">
                      <span className="block text-bone/80">{profile?.full_name || "—"}</span>
                      <span className="block text-[10px] text-ash">{profile?.email}</span>
                    </td>
                    <td className="px-4 py-3 text-bone/65">{typeMap.get(order.ticket_type_id) ?? "—"}</td>
                    <td className="px-4 py-3 font-mono text-[10px] text-bone/70">{order.quantity}</td>
                    <td className="px-4 py-3 font-mono text-[10px] text-bone/75">
                      {formatMoney(order.amount_paid_kobo)}
                      <span className="text-ash"> / {formatMoney(order.total_amount_kobo)}</span>
                    </td>
                    <td className={`px-4 py-3 font-mono text-[10px] ${outstanding > 0 && ["pending", "partially_paid"].includes(order.status) ? "text-blood" : "text-ash"}`}>
                      {formatMoney(outstanding)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[9px] uppercase tracking-[0.1em] text-ash">
                      {order.payment_plan}
                    </td>
                    <td className="px-4 py-3"><OrderStatusBadge status={order.status} /></td>
                    <td className="px-4 py-3 text-[10px] text-ash">{formatDateShort(order.created_at)}</td>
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

      <p className="mt-4 text-[11px] leading-relaxed text-ash">
        Showing the 100 most recent orders. Export the CSV for the full ledger, including attendee
        names, seat numbers and ticket codes.
      </p>
    </div>
  );
}
