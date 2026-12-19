"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Loader2, RefreshCw, X } from "lucide-react";
import {
  approveShopClaimAction,
  rejectShopClaimAction,
  verifyShopClaimAction,
} from "@/app/actions/shop-claims";
import type { ShopClaimAdminResult } from "@/lib/action-types";
import type { ShopClaimStatus } from "@/lib/types";

type Busy = "verify" | "approve" | "reject" | null;

export function AdminClaimActions({
  claimId,
  status,
  hasPass,
  paystackConfigured,
}: {
  claimId: string;
  status: ShopClaimStatus;
  hasPass: boolean;
  paystackConfigured: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [passUrl, setPassUrl] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("Payment not found on Paystack");

  if (status === "verified" && hasPass) return null;
  if (status === "rejected") return null;

  async function run(kind: Exclude<Busy, null>, task: () => Promise<ShopClaimAdminResult>) {
    setError("");
    setNotice("");
    setPassUrl("");
    setBusy(kind);
    try {
      const result = await task();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(result.message);
      if (result.passUrl) setPassUrl(result.passUrl);
      setRejecting(false);
      router.refresh();
    } catch {
      setError("The action failed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {status === "pending" ? (
          <>
            {paystackConfigured ? (
              <button
                type="button"
                onClick={() => run("verify", () => verifyShopClaimAction(claimId))}
                disabled={busy !== null}
                className="btn-primary !px-4 !py-2.5 !text-[9px] disabled:opacity-60"
              >
                {busy === "verify" ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Verifying
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Verify &amp; issue pass
                  </>
                )}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => run("approve", () => approveShopClaimAction(claimId))}
              disabled={busy !== null}
              className={
                paystackConfigured
                  ? "inline-flex items-center gap-2 border border-white/20 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/75 transition-colors hover:border-blood hover:text-bone disabled:opacity-60"
                  : "btn-primary !px-4 !py-2.5 !text-[9px] disabled:opacity-60"
              }
            >
              {busy === "approve" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Issuing
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  {paystackConfigured ? "Approve manually" : "Approve & issue pass"}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setRejecting((value) => !value)}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 border border-white/10 px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ash transition-colors hover:border-blood hover:text-blood disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" aria-hidden /> Decline
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => run("verify", () => verifyShopClaimAction(claimId))}
            disabled={busy !== null}
            className="btn-primary !px-4 !py-2.5 !text-[9px] disabled:opacity-60"
          >
            {busy === "verify" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Generating
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Generate missing pass
              </>
            )}
          </button>
        )}
      </div>

      {rejecting && status === "pending" ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={300}
            aria-label="Reason for declining this claim"
            placeholder="Reason for declining"
            className="field !py-2.5 text-[12px]"
          />
          <button
            type="button"
            onClick={() => run("reject", () => rejectShopClaimAction(claimId, reason))}
            disabled={busy !== null}
            className="inline-flex shrink-0 items-center justify-center gap-2 border border-blood bg-blood px-4 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#c80026] disabled:opacity-60"
          >
            {busy === "reject" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <X className="h-3.5 w-3.5" aria-hidden />
            )}
            Confirm decline
          </button>
        </div>
      ) : null}

      {status === "pending" && paystackConfigured ? (
        <p className="mt-3 text-[11px] leading-relaxed text-ash">
          Verify asks Paystack to confirm the reference and issues the QR pass automatically.
          Approve manually only after checking the payment in your Paystack dashboard.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-[12px] leading-relaxed text-bone/80">
          {error}
        </p>
      ) : null}
      {notice ? (
        <div role="status" className="mt-3 border border-emerald-500/30 bg-emerald-500/[0.05] px-3.5 py-3">
          <p className="flex items-start gap-2 text-[12px] leading-relaxed text-bone/80">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden />
            {notice}
          </p>
          {passUrl ? (
            <Link
              href={passUrl}
              target="_blank"
              className="mt-2 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-bone underline decoration-blood underline-offset-4"
            >
              Open QR pass <ArrowUpRight className="h-3 w-3" aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
