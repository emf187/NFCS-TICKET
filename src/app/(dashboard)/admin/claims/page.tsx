import Link from "next/link";
import { ArrowUpRight, ExternalLink, QrCode } from "lucide-react";
import { AdminClaimActions } from "@/components/admin-claim-actions";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { isPaystackConfigured } from "@/lib/env";
import { formatMoney } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ShopClaimRecord, ShopClaimStatus, ShopPassRecord } from "@/lib/types";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Awaiting confirmation" },
  { key: "verified", label: "Verified" },
  { key: "rejected", label: "Declined" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const STATUS_LABELS: Record<ShopClaimStatus, string> = {
  pending: "Awaiting confirmation",
  verified: "Verified",
  rejected: "Declined",
};

const STATUS_TONES: Record<ShopClaimStatus, string> = {
  pending: "border-blood/50 text-blood",
  verified: "border-emerald-500/40 text-emerald-300",
  rejected: "border-white/15 text-ash",
};

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div className="border border-white/10 bg-coal/25 p-4">
      <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ash">{label}</p>
      <p
        className={`mt-2 font-display text-3xl leading-none ${
          highlight && value > 0 ? "text-blood" : "text-bone"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export default async function AdminClaimsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin("/admin/claims");
  const admin = createAdminClient();
  if (!admin) {
    return (
      <div className="border border-blood/40 bg-blood/[0.05] p-6 text-sm text-bone/70">
        Supabase is not configured. Add the environment keys and apply migration{" "}
        <code className="text-bone">0006_paystack_shop_passes.sql</code>.
      </div>
    );
  }

  const params = await searchParams;
  const status = (FILTERS.find((filter) => filter.key === params.status)?.key ?? "all") as FilterKey;

  let listQuery = admin
    .from("shop_claims")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (status !== "all") listQuery = listQuery.eq("status", status);

  const [listResult, allCount, pendingCount, verifiedCount, rejectedCount] = await Promise.all([
    listQuery.returns<ShopClaimRecord[]>(),
    admin.from("shop_claims").select("id", { count: "exact", head: true }),
    admin.from("shop_claims").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin.from("shop_claims").select("id", { count: "exact", head: true }).eq("status", "verified"),
    admin.from("shop_claims").select("id", { count: "exact", head: true }).eq("status", "rejected"),
  ]);

  const rows = listResult.data ?? [];
  const claimIds = rows.map((row) => row.id);
  const { data: passes } = claimIds.length
    ? await admin
        .from("shop_passes")
        .select("*")
        .in("claim_id", claimIds)
        .returns<ShopPassRecord[]>()
    : { data: [] as ShopPassRecord[] };
  const passMap = new Map((passes ?? []).map((pass) => [pass.claim_id, pass]));

  const counts: Record<FilterKey, number> = {
    all: allCount.count ?? 0,
    pending: pendingCount.count ?? 0,
    verified: verifiedCount.count ?? 0,
    rejected: rejectedCount.count ?? 0,
  };

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
            Paystack payment windows
          </p>
          <h1 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.9] text-bone">
            PAYMENT CLAIMS.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-bone/50">
            Customers who paid in a Paystack payment window submit their reference here. Verified
            payments issue a QR pass automatically; anything Paystack cannot confirm lands here for
            a manual decision.
          </p>
        </div>
        <Link href="/claim" target="_blank" className="btn-ghost shrink-0 !px-4 !py-3">
          Claim page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </header>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Awaiting confirmation" value={counts.pending} highlight />
        <Stat label="Verified" value={counts.verified} />
        <Stat label="Declined" value={counts.rejected} />
        <Stat label="All claims" value={counts.all} />
      </div>

      {!isPaystackConfigured ? (
        <p className="mt-5 border-l-2 border-blood bg-blood/[0.05] px-4 py-3 text-[12px] leading-relaxed text-bone/70">
          Paystack is not configured in this environment, so claims cannot be verified
          automatically. Check each payment in your Paystack dashboard, then approve it here to
          issue the QR pass.
        </p>
      ) : null}

      <div className="no-scrollbar mt-6 flex items-center gap-1 overflow-x-auto border-b border-white/10">
        {FILTERS.map((filter) => {
          const href = `/admin/claims${filter.key === "all" ? "" : `?status=${filter.key}`}`;
          return (
            <Link
              key={filter.key}
              href={href}
              aria-current={status === filter.key ? "page" : undefined}
              className={`shrink-0 px-3 py-2.5 font-mono text-[9px] uppercase tracking-[0.14em] transition-colors ${
                status === filter.key
                  ? "border-b-2 border-blood text-bone"
                  : "border-b-2 border-transparent text-ash hover:text-bone"
              }`}
            >
              {filter.label}{" "}
              <span className="text-ash-dark">{counts[filter.key]}</span>
            </Link>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <div className="mt-8 border border-dashed border-white/15 p-10 text-center">
          <QrCode className="mx-auto h-6 w-6 text-blood" aria-hidden />
          <p className="display mt-5 text-3xl text-bone">NO CLAIMS HERE YET.</p>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-bone/55">
            {status === "pending"
              ? "Nothing is waiting for confirmation. New payment-window claims that Paystack cannot verify automatically will appear here."
              : "When a customer claims a Paystack payment window pass, it appears here."}
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {rows.map((claim) => {
            const pass = passMap.get(claim.id) ?? null;
            return (
              <article key={claim.id} className="border border-white/10 bg-coal/20 p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex border px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] ${STATUS_TONES[claim.status]}`}
                      >
                        {STATUS_LABELS[claim.status]}
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-blood">
                        {claim.window_label}
                      </span>
                    </div>
                    <h2 className="display mt-3 text-[clamp(1.5rem,2.8vw,2rem)] leading-none text-bone">
                      {claim.full_name}
                    </h2>
                    <p className="mt-2 break-all text-[12px] text-ash">
                      {claim.email}
                      {claim.phone ? ` · ${claim.phone}` : ""}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-bone/80">
                      Ref {claim.reference}
                    </p>
                    <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                      Claimed {formatDateTime(claim.created_at)}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-px border border-white/10 bg-white/10 sm:grid-cols-4">
                  <div className="bg-ink p-3.5">
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                      Amount
                    </dt>
                    <dd className="mt-1.5 text-sm text-bone/85">
                      {claim.amount_kobo && claim.amount_kobo > 0
                        ? formatMoney(claim.amount_kobo)
                        : "Not recorded"}
                    </dd>
                  </div>
                  <div className="bg-ink p-3.5">
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                      Channel
                    </dt>
                    <dd className="mt-1.5 text-sm capitalize text-bone/85">
                      {claim.channel ? claim.channel.replaceAll("_", " ") : "—"}
                    </dd>
                  </div>
                  <div className="bg-ink p-3.5">
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                      Confirmed via
                    </dt>
                    <dd className="mt-1.5 text-sm text-bone/85">
                      {claim.verification_source
                        ? claim.verification_source.replaceAll("_", " ")
                        : "Awaiting"}
                    </dd>
                  </div>
                  <div className="bg-ink p-3.5">
                    <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                      Pass
                    </dt>
                    <dd className="mt-1.5 font-mono text-[11px] text-bone/85">
                      {pass ? pass.ticket_code : "Not issued"}
                    </dd>
                  </div>
                </dl>

                {claim.rejection_reason ? (
                  <p className="mt-3 border-l-2 border-blood/60 bg-blood/[0.05] px-3.5 py-2.5 text-[12px] leading-relaxed text-bone/65">
                    Declined: {claim.rejection_reason}
                  </p>
                ) : null}

                {pass ? (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Link
                      href={`/pass/${pass.qr_token}`}
                      target="_blank"
                      className="inline-flex items-center gap-2 border border-white/15 px-3.5 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-bone/80 transition-colors hover:border-blood hover:text-bone"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden /> Open QR pass
                      <ArrowUpRight className="h-3 w-3" aria-hidden />
                    </Link>
                    <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                      {pass.status.replaceAll("_", " ")}
                      {pass.checked_in_at ? ` · ${formatDateTime(pass.checked_in_at)}` : ""}
                    </span>
                  </div>
                ) : null}

                <AdminClaimActions
                  claimId={claim.id}
                  status={claim.status}
                  hasPass={Boolean(pass)}
                  paystackConfigured={isPaystackConfigured}
                />
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
