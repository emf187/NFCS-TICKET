import Link from "next/link";
import { ArrowUpRight, ShieldAlert, Ticket as TicketIcon } from "lucide-react";
import { OrderStatusBadge } from "@/components/status-badge";
import { requireUser } from "@/lib/auth";
import { formatDateShort, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getOrdersForUser } from "@/lib/orders";

const PAYMENT_NOTICES: Record<string, { tone: "ok" | "warn" | "bad"; text: string }> = {
  success: {
    tone: "ok",
    text: "Payment verified. If the order is fully paid, your passes are now in My passes.",
  },
  pending: {
    tone: "warn",
    text: "Paystack has not confirmed the payment yet. This page updates once it does — open the order to refresh its status.",
  },
  failed: {
    tone: "bad",
    text: "That payment did not complete. Your seats may still be held — open the order to try again.",
  },
  attention: {
    tone: "bad",
    text: "We could not verify that payment automatically. Contact the organiser with your order reference before paying again.",
  },
  missing: {
    tone: "bad",
    text: "No payment reference was returned. Open your order to check its status.",
  },
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string; denied?: string }>;
}) {
  const session = await requireUser();
  const params = await searchParams;
  const orders = await getOrdersForUser(session.user.id).catch(() => []);
  const notice = params.payment ? PAYMENT_NOTICES[params.payment] : undefined;

  const activeOrders = orders.filter((order) => ["pending", "partially_paid"].includes(order.status));
  const balanceKobo = activeOrders.reduce(
    (sum, order) => sum + Math.max(0, order.total_amount_kobo - order.amount_paid_kobo),
    0,
  );
  const passes = orders.reduce(
    (sum, order) => sum + order.attendees.filter((attendee) => attendee.ticket_code).length,
    0,
  );

  return (
    <div>
      {params.denied ? (
        <div className="mb-6 flex items-start gap-3 border border-blood/40 bg-blood/[0.06] p-4">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blood" aria-hidden />
          <p className="text-[13px] leading-relaxed text-bone/75">
            That area needs organiser access. If you believe this is a mistake, ask the organiser to
            update your role.
          </p>
        </div>
      ) : null}

      {notice ? (
        <div
          className={`mb-6 border p-4 text-[13px] leading-relaxed ${
            notice.tone === "ok"
              ? "border-emerald-500/35 bg-emerald-500/[0.05] text-bone/80"
              : notice.tone === "warn"
                ? "border-blood/35 bg-blood/[0.05] text-bone/80"
                : "border-blood/50 bg-blood/[0.08] text-bone/85"
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      <div className="grid gap-px border border-white/12 bg-white/12 sm:grid-cols-3">
        {[
          { label: "Orders", value: String(orders.length), note: "Lifetime bookings" },
          { label: "Outstanding", value: formatMoney(balanceKobo), note: "Across open orders" },
          { label: "Passes", value: String(passes), note: "Issued and valid" },
        ].map((metric) => (
          <div key={metric.label} className="bg-ink p-5 sm:p-6">
            <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ash">{metric.label}</p>
            <p className="mt-3 font-display text-[clamp(1.8rem,3.4vw,2.6rem)] leading-none text-bone">
              {metric.value}
            </p>
            <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">{metric.note}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 flex items-end justify-between gap-4 border-b border-white/10 pb-4">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.24em] text-bone/70">
          Your orders <span className="text-blood">/ {String(orders.length).padStart(2, "0")}</span>
        </h2>
        <Link href="/#tickets" className="link-quiet font-mono text-[9px] uppercase tracking-[0.18em] text-bone/70">
          New booking <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="mt-6 border border-dashed border-white/15 p-10 text-center">
          <TicketIcon className="mx-auto h-6 w-6 text-blood" aria-hidden />
          <p className="display mt-5 text-3xl text-bone">NO ORDERS YET.</p>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-bone/55">
            When you reserve seats, the order, its receipts and its passes live here. The box office
            shows every category currently on sale.
          </p>
          <Link href="/#tickets" className="btn-primary mt-7">
            View admissions <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      ) : (
        <ul className="mt-5 space-y-4">
          {orders.map((order) => {
            const outstanding = Math.max(0, order.total_amount_kobo - order.amount_paid_kobo);
            const seats = order.attendees.map((attendee) => attendee.seat_number ?? "—");
            return (
              <li key={order.id}>
                <Link
                  href={`/account/orders/${order.id}`}
                  className="group grid gap-5 border border-white/12 bg-coal/25 p-5 transition-colors hover:border-blood/50 sm:grid-cols-12 sm:items-center sm:p-6"
                >
                  <div className="sm:col-span-4">
                    <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-blood">
                      {order.reference}
                    </p>
                    <p className="mt-2 font-display text-xl leading-tight text-bone">
                      {order.ticket_type?.name ?? "Admission"}
                    </p>
                    <p className="mt-1.5 text-[11px] text-ash">
                      {order.quantity} {order.quantity === 1 ? "seat" : "seats"} ·{" "}
                      {formatDateShort(order.created_at)}
                    </p>
                  </div>
                  <div className="sm:col-span-3">
                    <div className="flex flex-wrap gap-1.5">
                      {seats.map((seat, index) => (
                        <span
                          key={`${seat}-${index}`}
                          className="border border-white/15 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-bone/70"
                        >
                          {seat}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                      {order.payment_plan === "full" ? "Paid in full" : `Installments · ${order.installments.filter((item) => item.status === "paid").length}/${order.installments.length} paid`}
                    </p>
                  </div>
                  <div className="sm:col-span-3">
                    <p className="text-sm text-bone/80">{formatMoney(order.amount_paid_kobo)} paid</p>
                    <p className="mt-0.5 text-[11px] text-ash">
                      {outstanding > 0 ? `${formatMoney(outstanding)} outstanding` : "Nothing outstanding"}
                    </p>
                    <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
                      Updated {formatDateTime(order.updated_at)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:col-span-2 sm:justify-end">
                    <OrderStatusBadge status={order.status} />
                    <ArrowUpRight
                      className="h-4 w-4 text-ash transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-blood"
                      aria-hidden
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
