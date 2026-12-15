"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Loader2, XCircle } from "lucide-react";
import { beginOrderPaymentAction, cancelUnpaidOrderAction } from "@/app/actions/checkout";
import { formatMoney } from "@/lib/money";

export function OrderPaymentActions({
  orderId,
  dueKobo,
  canCancel,
  primaryLabel,
}: {
  orderId: string;
  dueKobo: number;
  canCancel: boolean;
  primaryLabel: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"pay" | "cancel" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function pay() {
    setError("");
    setBusy("pay");
    try {
      const result = await beginOrderPaymentAction(orderId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      window.location.assign(result.authorizationUrl);
    } catch {
      setError("Could not open the payment page. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    setError("");
    setBusy("cancel");
    try {
      const result = await cancelUnpaidOrderAction(orderId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(result.message ?? "The seats have been released.");
      setConfirmCancel(false);
      router.refresh();
    } catch {
      setError("Could not cancel the order.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={pay} disabled={busy !== null} className="btn-primary w-full disabled:opacity-60">
        {busy === "pay" ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Opening Paystack
          </>
        ) : (
          <>
            {primaryLabel} · {formatMoney(dueKobo)}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </>
        )}
      </button>

      {canCancel ? (
        confirmCancel ? (
          <div className="border border-blood/40 bg-blood/[0.06] p-4">
            <p className="text-[12px] leading-relaxed text-bone/75">
              Release these seats? This cannot be undone.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={cancel}
                disabled={busy !== null}
                className="flex-1 border border-blood bg-blood px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-white disabled:opacity-60"
              >
                {busy === "cancel" ? "Releasing…" : "Yes, release"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="flex-1 border border-white/20 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/70"
              >
                Keep seats
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            className="inline-flex w-full items-center justify-center gap-2 border border-white/15 px-3 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ash transition-colors hover:border-blood hover:text-bone"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden /> Release unpaid seats
          </button>
        )
      ) : null}

      {notice ? <p className="text-[11px] leading-relaxed text-bone/70">{notice}</p> : null}
      {error ? (
        <p role="alert" className="border-l-2 border-blood bg-blood/10 px-3 py-2 text-[11px] leading-relaxed text-bone/80">
          {error}
        </p>
      ) : null}
    </div>
  );
}
