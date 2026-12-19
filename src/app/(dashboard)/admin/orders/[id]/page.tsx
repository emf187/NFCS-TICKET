import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { AdminOrderActions } from "@/components/admin-order-actions";
import {
  InstallmentStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/status-badge";
import { requireAdmin } from "@/lib/auth";
import {
  formatDateShort,
  formatDateTime,
  formatDueDate,
  formatEventDate,
} from "@/lib/dates";
import { addressLabel, venueLabel } from "@/lib/event-display";
import { formatMoney } from "@/lib/money";
import { getOrderForAdmin } from "@/lib/orders";
import { requireAdminClient } from "@/lib/supabase/admin";
import type { ProfileRecord } from "@/lib/types";

interface EmailLogRow {
  id: string;
  recipient: string;
  template: string;
  subject: string;
  status: string;
  error: string | null;
  created_at: string;
}

interface AuditRow {
  id: number;
  actor_id: string | null;
  action: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

const EMAIL_TONES: Record<string, string> = {
  sent: "border-emerald-500/40 text-emerald-300",
  queued: "border-white/20 text-bone/60",
  failed: "border-blood/60 text-blood",
  skipped: "border-white/15 text-ash",
};

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin("/admin/orders");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const order = await getOrderForAdmin(id).catch(() => null);
  if (!order) notFound();

  const admin = requireAdminClient();
  const [profileResult, emailResult, auditResult] = await Promise.all([
    admin.from("profiles").select("*").eq("id", order.user_id).maybeSingle<ProfileRecord>(),
    admin
      .from("email_logs")
      .select("id, recipient, template, subject, status, error, created_at")
      .eq("order_id", order.id)
      .order("created_at", { ascending: false })
      .limit(20)
      .returns<EmailLogRow[]>(),
    admin
      .from("audit_logs")
      .select("id, actor_id, action, metadata, created_at")
      .eq("entity", "order")
      .eq("entity_id", order.id)
      .order("created_at", { ascending: false })
      .limit(20)
      .returns<AuditRow[]>(),
  ]);

  const profile = profileResult.data;
  const emailLogs = emailResult.data ?? [];
  const auditLogs = auditResult.data ?? [];

  const actorIds = [...new Set(auditLogs.map((row) => row.actor_id).filter(Boolean))] as string[];
  let actorMap = new Map<string, string>();
  if (actorIds.length) {
    const { data: actors } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", actorIds)
      .returns<Pick<ProfileRecord, "id" | "full_name" | "email">[]>();
    actorMap = new Map((actors ?? []).map((actor) => [actor.id, actor.full_name || actor.email]));
  }

  const outstanding = Math.max(0, order.total_amount_kobo - order.amount_paid_kobo);
  const paidInstallments = order.installments.filter((item) => item.status === "paid").length;
  const successfulPayments = order.payments.filter((payment) => payment.status === "success");
  const issued = order.attendees.filter((attendee) => attendee.ticket_status);
  const checkedIn = order.attendees.filter((attendee) => attendee.ticket_status === "checked_in");

  return (
    <div>
      <Link
        href="/admin/orders"
        className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-ash transition-colors hover:text-bone"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All orders
      </Link>

      <header className="mt-5 flex flex-col justify-between gap-5 border-b border-white/10 pb-7 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-blood">
            Order file · {formatDateShort(order.created_at)}
          </p>
          <h1 className="display mt-3 break-all text-[clamp(1.9rem,4.4vw,3.4rem)] leading-none text-bone">
            {order.reference}
          </h1>
          <p className="mt-3 text-sm text-bone/55">
            {profile?.full_name ? `${profile.full_name} · ` : ""}
            {profile?.email ?? "Unknown buyer"}
            {profile?.attendee_id ? ` · ${profile.attendee_id}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <span className="border border-white/15 px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
            {order.payment_plan === "full" ? "Full payment" : "Installment plan"}
          </span>
          <span className="border border-white/15 px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
            {order.quantity} {order.quantity === 1 ? "seat" : "seats"}
          </span>
          <a
            href={`/api/admin/orders/export?q=${encodeURIComponent(order.reference)}`}
            className="inline-flex h-8 items-center gap-2 border border-white/15 px-3 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
          >
            <Download className="h-3.5 w-3.5" aria-hidden /> CSV
          </a>
        </div>
      </header>

      <div className="mt-8 grid gap-10 xl:grid-cols-12 xl:gap-12">
        <div className="space-y-9 xl:col-span-8">
          <section className="grid gap-px border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Event",
                value: order.event?.name ?? "—",
                note: order.event ? formatEventDate(order.event.event_date) : "Date to be announced",
              },
              {
                label: "Venue",
                value: order.event ? venueLabel(order.event) : "—",
                note: order.event ? addressLabel(order.event) : "Location to be announced",
              },
              {
                label: "Category",
                value: order.ticket_type?.name ?? "Admission",
                note: `${order.quantity} × ${formatMoney(
                  order.quantity > 0 ? order.total_amount_kobo / order.quantity : 0,
                )}`,
              },
              {
                label: "Installments",
                value:
                  order.payment_plan === "installment"
                    ? `${paidInstallments}/${order.installments.length}`
                    : "None",
                note: order.payment_plan === "installment" ? "Settled / scheduled" : "Paid in one",
              },
            ].map((cell) => (
              <div key={cell.label} className="bg-ink p-4">
                <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">{cell.label}</p>
                <p className="mt-2 text-[13px] leading-snug text-bone/85">{cell.value}</p>
                <p className="mt-1 text-[10px] leading-relaxed text-ash">{cell.note}</p>
              </div>
            ))}
          </section>

          {order.cancel_reason ? (
            <div className="border border-white/12 bg-coal/30 p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ash">Closure note</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-bone/70">{order.cancel_reason}</p>
            </div>
          ) : null}

          <section>
            <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-bone/70">
                Attendees & passes
              </h2>
              <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                {issued.length} issued · {checkedIn.length} admitted
              </span>
            </div>
            <ul className="mt-3 divide-y divide-white/10 border border-white/10">
              {order.attendees.map((attendee, index) => (
                <li
                  key={attendee.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-4">
                    <span className="mt-0.5 font-mono text-[9px] tracking-[0.16em] text-blood">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-bone/85">{attendee.full_name}</p>
                      <p className="mt-0.5 text-[11px] text-ash">
                        {attendee.email} · {attendee.phone}
                      </p>
                      <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                        Seat {attendee.seat_number ?? "—"} ·{" "}
                        {attendee.ticket_code ? `Pass ${attendee.ticket_code}` : "No pass issued"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pl-7 sm:pl-0">
                    {attendee.ticket_status ? (
                      <span
                        className={`border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] ${
                          attendee.ticket_status === "checked_in"
                            ? "border-emerald-500/40 text-emerald-300"
                            : attendee.ticket_status === "issued"
                              ? "border-white/25 text-bone/70"
                              : "border-blood/50 text-blood"
                        }`}
                      >
                        {attendee.ticket_status.replaceAll("_", " ")}
                      </span>
                    ) : (
                      <span className="border border-white/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
                        withheld
                      </span>
                    )}
                    {attendee.qr_token ? (
                      <Link
                        href={`/tickets/${attendee.qr_token}`}
                        target="_blank"
                        className="inline-flex h-8 items-center gap-1.5 border border-white/15 px-2.5 font-mono text-[8px] uppercase tracking-[0.12em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
                      >
                        <QrCode className="h-3 w-3" aria-hidden /> Pass
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden />
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {order.payment_plan === "installment" && order.installments.length ? (
            <section>
              <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
                <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-bone/70">
                  Payment schedule
                </h2>
                <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                  {formatMoney(order.amount_paid_kobo)} of {formatMoney(order.total_amount_kobo)}
                </span>
              </div>
              <ol className="mt-3 divide-y divide-white/10 border border-white/10">
                {order.installments.map((item) => (
                  <li key={item.id} className="grid grid-cols-12 items-center gap-3 p-4">
                    <span className="col-span-1 font-mono text-[9px] tracking-[0.16em] text-blood">
                      {String(item.sequence).padStart(2, "0")}
                    </span>
                    <div className="col-span-5 sm:col-span-5">
                      <p className="text-[12px] text-bone/80">
                        {item.sequence === 1 ? "First installment" : `Installment ${item.sequence}`}
                      </p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                        Due {formatDueDate(item.due_date)}
                        {item.paid_at ? ` · paid ${formatDateShort(item.paid_at)}` : ""}
                      </p>
                    </div>
                    <div className="col-span-3 sm:col-span-3">
                      <p className="text-[12px] text-bone/80">{formatMoney(item.amount_due_kobo)}</p>
                      {item.amount_paid_kobo > 0 ? (
                        <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
                          {formatMoney(item.amount_paid_kobo)} paid
                        </p>
                      ) : null}
                    </div>
                    <div className="col-span-3 flex justify-end">
                      <InstallmentStatusBadge status={item.status} />
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section>
            <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-bone/70">
                Payment attempts
              </h2>
              <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                {successfulPayments.length} successful
              </span>
            </div>
            {order.payments.length === 0 ? (
              <p className="mt-3 border border-dashed border-white/12 p-5 text-[12px] text-ash">
                No payment attempt is recorded on this order yet.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-white/10 border border-white/10">
                {order.payments.map((payment) => (
                  <li key={payment.id} className="grid grid-cols-12 items-center gap-3 p-4">
                    <div className="col-span-12 sm:col-span-5">
                      <p className="break-all font-mono text-[9px] tracking-[0.06em] text-bone/80">
                        {payment.reference}
                      </p>
                      <p className="mt-1 text-[10px] text-ash">
                        {formatDateTime(payment.verified_at ?? payment.created_at)} ·{" "}
                        {payment.provider}
                        {payment.channel ? ` · ${payment.channel.replaceAll("_", " ")}` : ""}
                      </p>
                    </div>
                    <div className="col-span-6 sm:col-span-4">
                      <p className="text-[12px] text-bone/80">{formatMoney(payment.amount_kobo)}</p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
                        {payment.purpose}
                      </p>
                    </div>
                    <div className="col-span-6 flex justify-end sm:col-span-3">
                      <PaymentStatusBadge status={payment.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section>
              <div className="flex items-end justify-between gap-3 border-b border-white/10 pb-3">
                <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-bone/70">Email log</h2>
                <Mail className="h-3.5 w-3.5 text-blood" aria-hidden />
              </div>
              {emailLogs.length === 0 ? (
                <p className="mt-3 text-[11px] leading-relaxed text-ash">
                  No email has been attempted for this order.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-white/10">
                  {emailLogs.map((log) => (
                    <li key={log.id} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-bone/70">
                          {log.template}
                        </span>
                        <span
                          className={`border px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.12em] ${
                            EMAIL_TONES[log.status] ?? "border-white/15 text-ash"
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <p className="mt-1 break-all text-[10px] text-ash">{log.recipient}</p>
                      <p className="mt-0.5 text-[10px] text-ash-dark">
                        {formatDateTime(log.created_at)}
                        {log.error ? ` · ${log.error}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <div className="flex items-end justify-between gap-3 border-b border-white/10 pb-3">
                <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-bone/70">Audit trail</h2>
                <ShieldCheck className="h-3.5 w-3.5 text-blood" aria-hidden />
              </div>
              {auditLogs.length === 0 ? (
                <p className="mt-3 text-[11px] leading-relaxed text-ash">
                  No audit entries are recorded against this order.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-white/10">
                  {auditLogs.map((row) => (
                    <li key={row.id} className="py-3">
                      <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-bone/70">
                        {row.action}
                      </p>
                      <p className="mt-1 text-[10px] text-ash">
                        {formatDateTime(row.created_at)}
                        {row.actor_id ? ` · ${actorMap.get(row.actor_id) ?? "staff"}` : " · system"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        <aside className="xl:col-span-4">
          <div className="border border-white/12 bg-coal/30 p-5">
            <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-blood">Order total</p>
            <p className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] leading-none text-bone">
              {formatMoney(order.total_amount_kobo)}
            </p>
            <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-[12px]">
              <div className="flex justify-between text-bone/60">
                <dt>Paid</dt>
                <dd className="font-mono text-bone/85">{formatMoney(order.amount_paid_kobo)}</dd>
              </div>
              <div className="flex justify-between text-bone/60">
                <dt>Outstanding</dt>
                <dd className={`font-mono ${outstanding > 0 ? "text-blood" : "text-emerald-300"}`}>
                  {formatMoney(outstanding)}
                </dd>
              </div>
              <div className="flex justify-between text-bone/60">
                <dt>Refunded</dt>
                <dd className="font-mono text-bone/85">{formatMoney(order.amount_refunded_kobo)}</dd>
              </div>
              <div className="flex justify-between text-bone/60">
                <dt>Refund due</dt>
                <dd className={`font-mono ${order.refund_due_kobo > 0 ? "text-blood" : "text-bone/85"}`}>
                  {formatMoney(order.refund_due_kobo)}
                </dd>
              </div>
              <div className="flex justify-between text-bone/60">
                <dt>Created</dt>
                <dd className="text-bone/75">{formatDateTime(order.created_at)}</dd>
              </div>
              {order.paid_at ? (
                <div className="flex justify-between text-bone/60">
                  <dt>Fully paid</dt>
                  <dd className="text-bone/75">{formatDateTime(order.paid_at)}</dd>
                </div>
              ) : null}
            </dl>

            {order.reservation_expires_at && order.status === "pending" ? (
              <p className="mt-4 border-l-2 border-blood bg-blood/[0.05] px-3 py-2 font-mono text-[8px] uppercase leading-relaxed tracking-[0.12em] text-ash">
                Hold expires {formatDateTime(order.reservation_expires_at)}
              </p>
            ) : null}
          </div>

          <div className="mt-4">
            <AdminOrderActions
              orderId={order.id}
              status={order.status}
              totalKobo={order.total_amount_kobo}
              paidKobo={order.amount_paid_kobo}
              refundedKobo={order.amount_refunded_kobo}
              refundDueKobo={order.refund_due_kobo}
            />
          </div>

          <div className="mt-4 space-y-2 border border-white/10 p-4 text-[11px] leading-relaxed text-ash">
            <p className="inline-flex items-start gap-2">
              <CalendarDays className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
              Do not confirm a transfer you have not seen in the bank statement.
            </p>
            <p className="inline-flex items-start gap-2">
              <MapPin className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
              {order.event?.address || order.event?.venue || "Venue to be confirmed"}
            </p>
            <Link
              href={`/account/orders/${order.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 pt-1 text-bone/70 underline decoration-blood underline-offset-4 hover:text-bone"
            >
              Attendee view <ArrowUpRight className="h-3 w-3" aria-hidden />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
