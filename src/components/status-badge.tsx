import type { OrderStatus, PaymentStatus, InstallmentStatus } from "@/lib/types";

const ORDER_LABELS: Record<OrderStatus, string> = {
  pending: "Awaiting payment",
  partially_paid: "Part paid",
  paid: "Paid in full",
  cancelled: "Cancelled",
  expired: "Hold expired",
  refunded: "Refunded",
};

const ORDER_TONES: Record<OrderStatus, string> = {
  pending: "border-white/25 text-bone/70",
  partially_paid: "border-blood/50 text-blood",
  paid: "border-emerald-500/40 text-emerald-300",
  cancelled: "border-white/15 text-ash",
  expired: "border-white/15 text-ash",
  refunded: "border-white/25 text-bone/60",
};

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending: "Pending",
  success: "Successful",
  failed: "Failed",
  abandoned: "Abandoned",
  refunded: "Refunded",
};

const INSTALLMENT_LABELS: Record<InstallmentStatus, string> = {
  pending: "Scheduled",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
  waived: "Waived",
};

export function orderStatusLabel(status: OrderStatus): string {
  return ORDER_LABELS[status];
}

export function paymentStatusLabel(status: PaymentStatus): string {
  return PAYMENT_LABELS[status];
}

export function installmentStatusLabel(status: InstallmentStatus): string {
  return INSTALLMENT_LABELS[status];
}

export function OrderStatusBadge({ status, className = "" }: { status: OrderStatus; className?: string }) {
  return (
    <span
      className={`inline-flex items-center border px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] ${ORDER_TONES[status]} ${className}`}
    >
      {ORDER_LABELS[status]}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const tone =
    status === "success"
      ? "border-emerald-500/40 text-emerald-300"
      : status === "pending"
        ? "border-blood/50 text-blood"
        : "border-white/15 text-ash";
  return (
    <span className={`inline-flex border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.14em] ${tone}`}>
      {PAYMENT_LABELS[status]}
    </span>
  );
}

export function InstallmentStatusBadge({ status }: { status: InstallmentStatus }) {
  const tone =
    status === "paid"
      ? "border-emerald-500/40 text-emerald-300"
      : status === "overdue"
        ? "border-blood text-blood"
        : "border-white/15 text-ash";
  return (
    <span className={`inline-flex border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.14em] ${tone}`}>
      {INSTALLMENT_LABELS[status]}
    </span>
  );
}
