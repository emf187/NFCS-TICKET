import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Info,
  QrCode,
} from "lucide-react";
import { OrderPaymentActions } from "@/components/order-payment-actions";
import { ReservationCountdown } from "@/components/reservation-countdown";
import {
  InstallmentStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
  paymentStatusLabel,
} from "@/components/status-badge";
import { requireUser } from "@/lib/auth";
import { mergeContent } from "@/lib/content";
import { formatDateShort, formatDateTime, formatDueDate, formatEventDate } from "@/lib/dates";
import { locationLabel } from "@/lib/event-display";
import { nextInstallmentPayment } from "@/lib/installments";
import { formatMoney } from "@/lib/money";
import { getOrderForUser } from "@/lib/orders";

const NOTICES: Record<string, { tone: "ok" | "warn" | "bad"; title: string; text: string }> = {
  success: {
    tone: "ok",
    title: "Payment verified.",
    text: "Paystack confirmed the transaction and the server applied it. If this order is fully paid, every pass below is live.",
  },
  pending: {
    tone: "warn",
    title: "Waiting on Paystack.",
    text: "The payment has not been confirmed yet. Bank transfers can take a little longer. Refresh this page in a moment — do not pay twice.",
  },
  failed: {
    tone: "bad",
    title: "That payment did not complete.",
    text: "No money has been applied to this order from that attempt. You can start a fresh secure payment below.",
  },
  retry: {
    tone: "warn",
    title: "Your seats are held.",
    text: "The secure payment window did not open automatically. Use the button below to complete payment before the hold expires.",
  },
};

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const session = await requireUser(`/account/orders/${id}`);
  const order = await getOrderForUser(id, session.user.id).catch(() => null);
  if (!order) notFound();
  const contactEmail = mergeContent(order.event?.content).contact.email;

  const next = nextInstallmentPayment(
    order.installments,
    order.total_amount_kobo,
    order.amount_paid_kobo,
  );
  const dueKobo = next?.amountKobo ?? 0;
  const canPay = ["pending", "partially_paid"].includes(order.status) && dueKobo > 0;
  const fullyPaid = order.status === "paid";
  const notice = query.payment ? NOTICES[query.payment] : undefined;
  const outstanding = Math.max(0, order.total_amount_kobo - order.amount_paid_kobo);
  const paidPercent =
    order.total_amount_kobo > 0
      ? Math.min(100, Math.floor((order.amount_paid_kobo / order.total_amount_kobo) * 10000) / 100)
      : 0;
  const issued = order.attendees.filter((attendee) => attendee.ticket_code);

  const primaryLabel =
    order.payment_plan === "installment"
      ? next?.purpose === "initial"
        ? "Pay deposit"
        : next?.purpose === "balance"
          ? "Clear balance"
          : "Pay next installment"
      : "Complete payment";

  return (
    <div>
      <Link
        href="/account"
        className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-ash transition-colors hover:text-bone"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All orders
      </Link>

      <header className="mt-6 flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-blood">
            {order.reference}
          </p>
          <h2 className="display mt-3 text-[clamp(2rem,4.6vw,3.4rem)] leading-none text-bone">
            {order.ticket_type?.name ?? "Admission"}
          </h2>
          <p className="mt-3 text-sm text-bone/55">
            {order.event ? formatEventDate(order.event.event_date) : "Date to be announced"}
            {order.event ? ` · ${locationLabel(order.event)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <span className="border border-white/15 px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
            {order.payment_plan === "full" ? "Full payment" : "Installment plan"}
          </span>
          {order.status === "pending" && order.reservation_expires_at ? (
            <ReservationCountdown expiresAt={order.reservation_expires_at} />
          ) : null}
        </div>
      </header>

      {order.payment_plan === "installment" ? (
        <section className="mt-6 border border-white/12 bg-coal/30 p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-blood">
                Installment progress
              </p>
              <p className="mt-2 font-display text-[clamp(1.7rem,3vw,2.3rem)] leading-none text-bone">
                {paidPercent.toFixed(2)}% paid
              </p>
            </div>
            <div className="grid grid-cols-3 gap-5 text-right sm:gap-8">
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">Total</p>
                <p className="mt-1 font-mono text-[12px] text-bone/85">{formatMoney(order.total_amount_kobo)}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">Paid</p>
                <p className="mt-1 font-mono text-[12px] text-bone/85">{formatMoney(order.amount_paid_kobo)}</p>
              </div>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">Remaining</p>
                <p className={`mt-1 font-mono text-[12px] ${outstanding > 0 ? "text-blood" : "text-emerald-300"}`}>
                  {formatMoney(outstanding)}
                </p>
              </div>
            </div>
          </div>
          <div
            role="progressbar"
            aria-label="Installment payment progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={paidPercent}
            className="mt-4 h-1.5 w-full overflow-hidden bg-white/10"
          >
            <div
              className={`h-full ${outstanding > 0 ? "bg-blood" : "bg-emerald-400/80"}`}
              style={{ width: `${Math.max(paidPercent, order.amount_paid_kobo > 0 ? 2 : 0)}%` }}
            />
          </div>
          {next && dueKobo > 0 && canPay ? (
            <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-bone/60">
              Next payment: {formatMoney(dueKobo)}
              {next.installment ? ` · due ${formatDueDate(next.installment.due_date)}` : " · balance"}
            </p>
          ) : null}
        </section>
      ) : null}

      {notice ? (
        <div
          className={`mt-6 border p-4 ${
            notice.tone === "ok"
              ? "border-emerald-500/35 bg-emerald-500/[0.05]"
              : notice.tone === "warn"
                ? "border-blood/35 bg-blood/[0.05]"
                : "border-blood/55 bg-blood/[0.09]"
          }`}
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-bone/85">{notice.title}</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-bone/60">{notice.text}</p>
        </div>
      ) : null}

      {order.status === "partially_paid" ? (
        <div className="mt-6 flex items-start gap-3 border border-blood/40 bg-blood/[0.05] p-4">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blood" aria-hidden />
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-blood">
              Provisional receipt — not an admission ticket
            </p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-bone/60">
              This order is part paid. Your seats are reserved while the plan is current, but no
              pass exists until the balance reaches {formatMoney(order.total_amount_kobo)}. Do not
              present this page at the door.
            </p>
          </div>
        </div>
      ) : null}

      {["cancelled", "expired", "refunded"].includes(order.status) ? (
        <div className="mt-6 border border-white/15 bg-coal/30 p-4">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ash">
            This order is closed
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-bone/60">
            {order.cancel_reason ?? "This order is no longer active."}
          </p>
          {order.refund_due_kobo > 0 ? (
            <p className="mt-2 text-[12px] text-bone/75">
              {formatMoney(order.refund_due_kobo)} is recorded for refund. The organiser will
              contact you about returning it to the original payment method.
            </p>
          ) : null}
          {order.amount_refunded_kobo > 0 ? (
            <p className="mt-2 text-[12px] text-bone/75">
              {formatMoney(order.amount_refunded_kobo)} has been refunded
              {order.refund_reference ? ` · ${order.refund_reference}` : ""}.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-9 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-10 lg:col-span-8">
          <section>
            <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.22em] text-bone/70">
                Seats & attendees
              </h3>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                {order.quantity} {order.quantity === 1 ? "seat" : "seats"}
              </span>
            </div>

            <ul className="mt-3 divide-y divide-white/10 border border-white/10">
              {order.attendees.map((attendee, index) => {
                const passable = Boolean(attendee.qr_token) && attendee.ticket_status === "issued";
                return (
                  <li key={attendee.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-4">
                      <span className="mt-0.5 font-mono text-[9px] tracking-[0.16em] text-blood">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-bone/85">{attendee.full_name}</p>
                        <p className="mt-0.5 text-[11px] text-ash">{attendee.email}</p>
                        <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                          Seat {attendee.seat_number ?? "—"} ·{" "}
                          {attendee.ticket_code ? `Pass ${attendee.ticket_code}` : "Pass withheld"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pl-7 sm:pl-0">
                      {passable && attendee.qr_token ? (
                        <>
                          <Link
                            href={`/tickets/${attendee.qr_token}`}
                            className="inline-flex items-center gap-2 border border-white/15 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/80 transition-colors hover:border-blood hover:text-bone"
                          >
                            <QrCode className="h-3.5 w-3.5" aria-hidden /> Open pass
                          </Link>
                          <a
                            href={`/api/tickets/${attendee.qr_token}/pdf`}
                            className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-bone/70 transition-colors hover:border-blood hover:text-bone"
                            aria-label={`Download PDF for ${attendee.full_name}`}
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden />
                          </a>
                        </>
                      ) : attendee.ticket_status === "checked_in" ? (
                        <span className="inline-flex items-center gap-2 border border-emerald-500/40 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Admitted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2 border border-white/10 px-3 py-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                          <Clock className="h-3.5 w-3.5" aria-hidden /> Not issued
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {issued.length > 0 ? (
              <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ash">
                <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-400/80" aria-hidden />
                {issued.length} {issued.length === 1 ? "pass has" : "passes have"} been issued.
                Each pass admits one person once and is scanned at the door.
              </p>
            ) : null}
          </section>

          {order.payment_plan === "installment" && order.installments.length ? (
            <section>
              <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.22em] text-bone/70">
                  Payment schedule
                </h3>
                <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                  {order.installments.filter((item) => item.status === "paid").length} of{" "}
                  {order.installments.length} settled
                </span>
              </div>
              <ol className="mt-3 divide-y divide-white/10 border border-white/10">
                {order.installments.map((item) => (
                  <li key={item.id} className="grid grid-cols-12 items-center gap-3 p-4">
                    <span className="col-span-1 font-mono text-[9px] tracking-[0.16em] text-blood">
                      {String(item.sequence).padStart(2, "0")}
                    </span>
                    <div className="col-span-5 sm:col-span-4">
                      <p className="text-[12px] text-bone/80">
                        {item.sequence === 1 ? "First installment" : `Installment ${item.sequence}`}
                      </p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                        Due {formatDueDate(item.due_date)}
                      </p>
                    </div>
                    <div className="col-span-3 sm:col-span-4">
                      <p className="text-[12px] text-bone/80">{formatMoney(item.amount_due_kobo)}</p>
                      {item.amount_paid_kobo > 0 && item.amount_paid_kobo < item.amount_due_kobo ? (
                        <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                          {formatMoney(item.amount_paid_kobo)} paid
                        </p>
                      ) : null}
                    </div>
                    <div className="col-span-3 flex justify-end sm:col-span-3">
                      <InstallmentStatusBadge status={item.status} />
                    </div>
                  </li>
                ))}
              </ol>
              {order.event?.late_policy ? (
                <p className="mt-3 text-[11px] leading-relaxed text-ash">{order.event.late_policy}</p>
              ) : null}
            </section>
          ) : null}

          <section>
            <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-3">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.22em] text-bone/70">
                Receipts & payments
              </h3>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                Server-verified only
              </span>
            </div>
            {order.payments.length === 0 ? (
              <p className="mt-4 border border-dashed border-white/12 p-5 text-[12px] leading-relaxed text-ash">
                No payment has been recorded yet. Receipts appear here after Paystack confirms a
                transaction, or after the organiser records a bank transfer.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-white/10 border border-white/10">
                {order.payments.map((payment) => (
                  <li key={payment.id} className="grid grid-cols-12 items-center gap-3 p-4">
                    <div className="col-span-12 sm:col-span-5">
                      <p className="font-mono text-[9px] tracking-[0.08em] text-bone/80">
                        {payment.reference}
                      </p>
                      <p className="mt-1 text-[10px] text-ash">
                        {formatDateTime(payment.verified_at ?? payment.created_at)} ·{" "}
                        <span className="capitalize">{(payment.channel ?? payment.payment_method ?? "paystack").replaceAll("_", " ")}</span>
                      </p>
                    </div>
                    <div className="col-span-6 sm:col-span-4">
                      <p className="text-[12px] text-bone/80">{formatMoney(payment.amount_kobo)}</p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                        {payment.purpose}
                      </p>
                    </div>
                    <div className="col-span-6 flex justify-end sm:col-span-3">
                      <span title={paymentStatusLabel(payment.status)}>
                        <PaymentStatusBadge status={payment.status} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ash">
              <FileText className="mt-px h-3.5 w-3.5 shrink-0 text-blood/80" aria-hidden />
              Receipts stay available here. A provisional receipt does not grant admission.
            </p>
          </section>
        </div>

        <aside className="lg:col-span-4">
          <div className="border border-white/12 bg-coal/30 p-6 lg:sticky lg:top-28">
            <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-blood">Order total</p>
            <p className="mt-2 font-display text-[clamp(2rem,4vw,2.8rem)] leading-none text-bone">
              {formatMoney(order.total_amount_kobo)}
            </p>
            <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-[12px]">
              <div className="flex justify-between text-bone/60">
                <dt>Paid to date</dt>
                <dd className="font-mono text-bone/85">{formatMoney(order.amount_paid_kobo)}</dd>
              </div>
              <div className="flex justify-between text-bone/60">
                <dt>Outstanding</dt>
                <dd className={`font-mono ${outstanding > 0 ? "text-blood" : "text-emerald-300"}`}>
                  {formatMoney(outstanding)}
                </dd>
              </div>
              <div className="flex justify-between text-bone/60">
                <dt>Created</dt>
                <dd className="text-bone/75">{formatDateShort(order.created_at)}</dd>
              </div>
              {order.paid_at ? (
                <div className="flex justify-between text-bone/60">
                  <dt>Fully paid</dt>
                  <dd className="text-bone/75">{formatDateShort(order.paid_at)}</dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-6">
              {canPay ? (
                <OrderPaymentActions
                  orderId={order.id}
                  dueKobo={dueKobo}
                  canCancel={order.status === "pending" && order.amount_paid_kobo === 0}
                  primaryLabel={primaryLabel}
                />
              ) : fullyPaid ? (
                <Link href="/account/tickets" className="btn-primary w-full">
                  View my passes <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              ) : (
                <Link href="/#tickets" className="btn-ghost w-full">
                  Start a new booking
                </Link>
              )}
            </div>

            <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-ash">
              <p>Order reference: <span className="text-bone/75">{order.reference}</span></p>
              <p>
                Questions?{" "}
                <a
                  href={`mailto:${contactEmail}`}
                  className="text-bone underline decoration-blood underline-offset-4"
                >
                  Contact the organiser
                </a>
                .
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
