"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Check,
  Loader2,
  Mail,
  RotateCcw,
  XCircle,
} from "lucide-react";
import {
  cancelOrderAdminAction,
  recordManualPaymentAction,
  recordRefundAction,
  refundViaPaystackAction,
  resendTicketsAction,
} from "@/app/actions/admin";
import { formatMoney, koboToNairaInput, nairaToKobo } from "@/lib/money";
import type { OrderStatus } from "@/lib/types";

type Pending = "payment" | "refund" | "paystackRefund" | "cancel" | "resend" | null;

export function AdminOrderActions({
  orderId,
  status,
  totalKobo,
  paidKobo,
  refundedKobo,
  refundDueKobo,
}: {
  orderId: string;
  status: OrderStatus;
  totalKobo: number;
  paidKobo: number;
  refundedKobo: number;
  refundDueKobo: number;
}) {
  const router = useRouter();
  const outstanding = Math.max(0, totalKobo - paidKobo);
  const refundable = Math.max(0, paidKobo - refundedKobo);
  const open = status === "pending" || status === "partially_paid";
  const fullyPaid = status === "paid";
  const canRefund = refundable > 0 && !["cancelled", "expired"].includes(status);

  const [paymentAmount, setPaymentAmount] = useState(koboToNairaInput(outstanding));
  const [bankReference, setBankReference] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [refundAmount, setRefundAmount] = useState(koboToNairaInput(refundDueKobo || refundable));
  const [refundReference, setRefundReference] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [cancelReason, setCancelReason] = useState("Cancelled by organiser");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(kind: Exclude<Pending, null>, task: () => Promise<{ ok: boolean; message?: string; error?: string }>) {
    setError("");
    setNotice("");
    setPending(kind);
    try {
      const result = await task();
      if (!result.ok) {
        setError(result.error ?? "That action could not be completed.");
        return;
      }
      setNotice(result.message ?? "Saved.");
      setBankReference("");
      setPaymentNote("");
      setRefundReference("");
      setRefundNote("");
      setConfirmCancel(false);
      router.refresh();
    } catch {
      setError("The action failed. Check your connection and try again.");
    } finally {
      setPending(null);
    }
  }

  function submitPayment(event: React.FormEvent) {
    event.preventDefault();
    const amountKobo = nairaToKobo(paymentAmount);
    if (amountKobo <= 0) {
      setError("Enter the amount that was received.");
      return;
    }
    if (amountKobo > outstanding) {
      setError(`That is more than the ${formatMoney(outstanding)} outstanding balance.`);
      return;
    }
    void run("payment", () =>
      recordManualPaymentAction({
        orderId,
        amountKobo,
        bankReference: bankReference.trim(),
        note: paymentNote.trim(),
      }),
    );
  }

  function submitRefund(event: React.FormEvent) {
    event.preventDefault();
    const amountKobo = nairaToKobo(refundAmount);
    if (amountKobo <= 0) {
      setError("Enter the amount refunded.");
      return;
    }
    if (amountKobo > refundable) {
      setError(`At most ${formatMoney(refundable)} can be refunded on this order.`);
      return;
    }
    void run("refund", () =>
      recordRefundAction({
        orderId,
        amountKobo,
        refundReference: refundReference.trim(),
        note: refundNote.trim(),
      }),
    );
  }

  function submitPaystackRefund() {
    setError("");
    setNotice("");
    const amountKobo = nairaToKobo(refundAmount);
    if (amountKobo <= 0) {
      setError("Enter the amount to refund.");
      return;
    }
    if (amountKobo > refundable) {
      setError(`At most ${formatMoney(refundable)} can be refunded on this order.`);
      return;
    }
    void run("paystackRefund", () =>
      refundViaPaystackAction({
        orderId,
        amountKobo,
        note: refundNote.trim(),
      }),
    );
  }

  function submitCancel(event: React.FormEvent) {
    event.preventDefault();
    if (!confirmCancel) {
      setError("Tick the confirmation before cancelling the order.");
      return;
    }
    void run("cancel", () => cancelOrderAdminAction(orderId, cancelReason.trim()));
  }

  return (
    <div className="space-y-4">
      {notice ? (
        <div className="flex items-start gap-2 border border-emerald-500/35 bg-emerald-500/[0.05] p-3.5">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
          <p className="text-[12px] leading-relaxed text-bone/80">{notice}</p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="border-l-2 border-blood bg-blood/10 px-3.5 py-3 text-[12px] leading-relaxed text-bone/85">
          {error}
        </p>
      ) : null}

      {open ? (
        <section className="border border-white/12 bg-coal/30 p-5">
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-blood" aria-hidden />
            <h3 className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/75">
              Record a bank transfer
            </h3>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ash">
            Only record money that has actually landed. {formatMoney(outstanding)} is outstanding.
            Recording the full balance issues every pass automatically.
          </p>
          <form onSubmit={submitPayment} className="mt-4 space-y-3" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manual-amount" className="field-label">
                  Amount received (₦)
                </label>
                <input
                  id="manual-amount"
                  type="text"
                  inputMode="decimal"
                  value={paymentAmount}
                  onChange={(event) => setPaymentAmount(event.target.value)}
                  className="field font-mono"
                  required
                />
              </div>
              <div>
                <label htmlFor="manual-reference" className="field-label">
                  Bank reference
                </label>
                <input
                  id="manual-reference"
                  type="text"
                  value={bankReference}
                  onChange={(event) => setBankReference(event.target.value)}
                  placeholder="Transfer narration / session ID"
                  className="field font-mono text-[13px]"
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="manual-note" className="field-label">
                Note (optional)
              </label>
              <input
                id="manual-note"
                type="text"
                value={paymentNote}
                onChange={(event) => setPaymentNote(event.target.value)}
                placeholder="Who confirmed it, and when"
                className="field text-[13px]"
              />
            </div>
            <button
              type="submit"
              disabled={pending !== null}
              className="btn-primary w-full !py-3 disabled:opacity-60"
            >
              {pending === "payment" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Applying payment
                </>
              ) : (
                <>Apply payment</>
              )}
            </button>
          </form>
        </section>
      ) : null}

      {fullyPaid ? (
        <section className="border border-white/12 bg-coal/30 p-5">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-blood" aria-hidden />
            <h3 className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/75">
              Passes
            </h3>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ash">
            Resend each attendee their personal QR pass. Every send is logged.
          </p>
          <button
            type="button"
            disabled={pending !== null}
            onClick={() => void run("resend", () => resendTicketsAction(orderId))}
            className="btn-ghost mt-4 w-full !py-3 disabled:opacity-60"
          >
            {pending === "resend" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Sending
              </>
            ) : (
              <>
                <Mail className="h-3.5 w-3.5" aria-hidden /> Resend passes
              </>
            )}
          </button>
        </section>
      ) : null}

      {canRefund ? (
        <section className="border border-white/12 bg-coal/30 p-5">
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-blood" aria-hidden />
            <h3 className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/75">
              Refund a payment
            </h3>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ash">
            Use <strong className="text-bone/75">Refund via Paystack</strong> to initiate the refund
            through the Paystack API for one successful transaction (uses the amount and note
            below), or process it in Paystack first and record it with the refund reference. A full
            refund voids every un-scanned pass and releases the seats. Up to{" "}
            {formatMoney(refundable)} is refundable.
          </p>
          <form onSubmit={submitRefund} className="mt-4 space-y-3" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="refund-amount" className="field-label">
                  Amount refunded (₦)
                </label>
                <input
                  id="refund-amount"
                  type="text"
                  inputMode="decimal"
                  value={refundAmount}
                  onChange={(event) => setRefundAmount(event.target.value)}
                  className="field font-mono"
                  required
                />
              </div>
              <div>
                <label htmlFor="refund-reference" className="field-label">
                  Paystack refund reference
                </label>
                <input
                  id="refund-reference"
                  type="text"
                  value={refundReference}
                  onChange={(event) => setRefundReference(event.target.value)}
                  placeholder="REF-…"
                  className="field font-mono text-[13px]"
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="refund-note" className="field-label">
                Reason / note
              </label>
              <input
                id="refund-note"
                type="text"
                value={refundNote}
                onChange={(event) => setRefundNote(event.target.value)}
                placeholder="Requested by attendee"
                className="field text-[13px]"
              />
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={submitPaystackRefund}
                disabled={pending !== null}
                className="btn-primary flex-1 !py-3 disabled:opacity-60"
              >
                {pending === "paystackRefund" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Refunding via Paystack
                  </>
                ) : (
                  <>Refund via Paystack</>
                )}
              </button>
              <button
                type="submit"
                disabled={pending !== null}
                className="btn-ghost flex-1 !py-3 disabled:opacity-60"
              >
                {pending === "refund" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Recording refund
                  </>
                ) : (
                  <>Record refund</>
                )}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {open ? (
        <section className="border border-blood/30 bg-blood/[0.04] p-5">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 text-blood" aria-hidden />
            <h3 className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/75">
              Cancel the order
            </h3>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ash">
            Cancelling releases the seats and voids unissued passes. Any money already received is
            recorded as due for refund — it is not automatically returned.
          </p>
          <form onSubmit={submitCancel} className="mt-4 space-y-3" noValidate>
            <div>
              <label htmlFor="cancel-reason" className="field-label">
                Reason
              </label>
              <input
                id="cancel-reason"
                type="text"
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                className="field text-[13px]"
              />
            </div>
            <label className="flex cursor-pointer items-start gap-3 text-[11px] leading-relaxed text-bone/70">
              <input
                type="checkbox"
                checked={confirmCancel}
                onChange={(event) => setConfirmCancel(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#B00020]"
              />
              I understand the seats will be released immediately.
            </label>
            <button
              type="submit"
              disabled={pending !== null}
              className="inline-flex w-full items-center justify-center gap-2 border border-blood bg-transparent px-4 py-3 font-mono text-[9px] uppercase tracking-[0.18em] text-blood transition-colors hover:bg-blood hover:text-white disabled:opacity-60"
            >
              {pending === "cancel" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Cancelling
                </>
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5" aria-hidden /> Cancel order
                </>
              )}
            </button>
          </form>
        </section>
      ) : null}

      {!open && !fullyPaid && !canRefund ? (
        <p className="border border-white/10 p-4 text-[11px] leading-relaxed text-ash">
          This order is closed. No further payment, refund or cancellation can be recorded from
          here.
        </p>
      ) : null}
    </div>
  );
}
