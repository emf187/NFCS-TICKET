import "server-only";

import { randomBytes } from "node:crypto";
import { writeAudit } from "@/lib/audit";
import { randomToken } from "@/lib/codes";
import { mergeContent } from "@/lib/content";
import { isEmailConfigured, isPaystackConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { getEventRecord } from "@/lib/event";
import { sendShopClaimPendingEmail, sendShopPassEmail } from "@/lib/notifications";
import { verifyTransaction, type PaystackTransaction } from "@/lib/paystack";
import { createAdminClient, requireAdminClient } from "@/lib/supabase/admin";
import type { ClaimShopPassResult, ShopClaimAdminResult } from "@/lib/action-types";
import type {
  EventRecord,
  PaymentWindow,
  ShopClaimRecord,
  ShopPassRecord,
  ShopPassView,
} from "@/lib/types";
import { shopClaimSchema, type ShopClaimInput } from "@/lib/validation";

type AdminClient = ReturnType<typeof requireAdminClient>;

const FAILED_PAYSTACK_STATUSES = ["failed", "reversed", "abandoned"];

type VerifyOutcome =
  | { state: "issued"; claim: ShopClaimRecord; pass: ShopPassRecord }
  | { state: "pending"; claim: ShopClaimRecord; message: string }
  | { state: "failed"; error: string };

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function shopPassPath(pass: Pick<ShopPassRecord, "qr_token">): string {
  return `/pass/${pass.qr_token}`;
}

function pendingMessage(reference: string, stillConfirming: boolean): string {
  return stillConfirming
    ? `Paystack is still confirming this payment. Your claim is saved under reference ${reference}. Submit the same reference again shortly, or wait for the organiser to confirm it — your QR pass will be issued once payment is confirmed.`
    : `We have saved your claim under reference ${reference} for the organiser to confirm. Your QR pass will be issued and emailed once the payment is confirmed.`;
}

async function sendPassEmailBestEffort(
  claim: ShopClaimRecord,
  pass: ShopPassRecord,
  event?: EventRecord | null,
): Promise<void> {
  if (!isEmailConfigured) return;
  const eventRecord = event ?? (await getEventRecord().catch(() => null));
  if (!eventRecord) return;
  try {
    await sendShopPassEmail({ pass, claim, event: eventRecord });
  } catch {
    // Email is best-effort; the pass page and PDF are already live.
  }
}

/** Create the single QR pass attached to a verified claim. Idempotent per claim. */
async function issueShopPass(
  claim: ShopClaimRecord,
): Promise<{ pass: ShopPassRecord; created: boolean }> {
  const admin = requireAdminClient();
  const { data: existing } = await admin
    .from("shop_passes")
    .select("*")
    .eq("claim_id", claim.id)
    .maybeSingle<ShopPassRecord>();
  if (existing) return { pass: existing, created: false };

  const event = await getEventRecord();
  if (!event) {
    throw new AppError("The event is not configured yet. Please contact the organiser.", {
      status: 503,
    });
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await admin
      .from("shop_passes")
      .insert({
        claim_id: claim.id,
        event_id: event.id,
        ticket_code: `AF10-S${randomToken(8)}`,
        qr_token: randomBytes(32).toString("hex"),
        attendee_name: claim.full_name,
        email: claim.email,
        phone: claim.phone,
        category_label: claim.window_label,
        status: "issued",
      })
      .select("*")
      .single<ShopPassRecord>();

    if (!error && data) {
      await writeAudit({
        actorId: claim.verified_by ?? null,
        action: "shop_pass.issued",
        entity: "shop_pass",
        entityId: data.id,
        metadata: {
          claim_id: claim.id,
          reference: claim.reference,
          window_id: claim.window_id,
          amount_kobo: claim.amount_kobo,
          source: claim.verification_source,
        },
      });
      return { pass: data, created: true };
    }

    if (error?.code === "23505") {
      const { data: raced } = await admin
        .from("shop_passes")
        .select("*")
        .eq("claim_id", claim.id)
        .maybeSingle<ShopPassRecord>();
      if (raced) return { pass: raced, created: false };
      continue; // Extremely rare code/token collision — retry with fresh values.
    }

    throw new AppError("We could not generate the QR pass. Please try again.", { status: 500 });
  }

  throw new AppError("We could not generate the QR pass. Please try again.", { status: 500 });
}

async function ensurePassForClaim(
  claim: ShopClaimRecord,
  event?: EventRecord | null,
): Promise<ShopPassRecord> {
  const { pass, created } = await issueShopPass(claim);
  if (created) await sendPassEmailBestEffort(claim, pass, event);
  return pass;
}

function transactionEmail(transaction: PaystackTransaction): string {
  return transaction.customer?.email?.trim().toLowerCase() ?? "";
}

/** Check the verified Paystack transaction matches the claim and our rules. */
function validateTransaction(
  transaction: PaystackTransaction,
  reference: string,
  claimEmail: string,
): { amountKobo: number } | { error: string } {
  if (transaction.reference !== reference) {
    return { error: "We could not match that payment reference. Check it and try again." };
  }
  if ((transaction.currency ?? "NGN") !== "NGN") {
    return { error: "That payment was not made in Naira (NGN). Please contact the organiser." };
  }
  const amount = Number(transaction.amount);
  if (!Number.isInteger(amount) || amount <= 0) {
    return { error: "Paystack did not return a valid amount for that reference. Please contact the organiser." };
  }
  const payerEmail = transactionEmail(transaction);
  if (payerEmail && !sameEmail(payerEmail, claimEmail)) {
    return {
      error:
        "Use the same email address you entered in the Paystack payment window, or contact the organiser with your receipt.",
    };
  }
  return { amountKobo: amount };
}

async function markVerifiedAndIssue(
  claim: ShopClaimRecord,
  transaction: PaystackTransaction | null,
  options: {
    source: "paystack_api" | "admin";
    actorId?: string | null;
    event?: EventRecord | null;
  },
): Promise<{ claim: ShopClaimRecord; pass: ShopPassRecord }> {
  const admin = requireAdminClient();
  const now = new Date().toISOString();
  const update: Record<string, unknown> = {
    status: "verified",
    verification_source: options.source,
    verified_at: now,
    verified_by: options.actorId ?? null,
    rejection_reason: null,
  };
  if (transaction) {
    update.provider_transaction_id = String(transaction.id);
    update.amount_kobo = Number(transaction.amount);
    update.currency = transaction.currency ?? "NGN";
    update.channel = transaction.channel ?? null;
    update.provider_payload = transaction as unknown as Record<string, unknown>;
  }

  const { data: updated, error } = await admin
    .from("shop_claims")
    .update(update)
    .eq("id", claim.id)
    .neq("status", "rejected")
    .select("*")
    .maybeSingle<ShopClaimRecord>();

  if (error || !updated) {
    throw new AppError("We could not confirm that claim. Please contact the organiser.", {
      status: 500,
    });
  }

  const pass = await ensurePassForClaim(updated, options.event);
  return { claim: updated, pass };
}

/** Ask Paystack about a pending claim and issue its pass if the payment is confirmed. */
async function tryVerifyClaim(
  claim: ShopClaimRecord,
  event?: EventRecord | null,
): Promise<VerifyOutcome> {
  if (!isPaystackConfigured) {
    return { state: "pending", claim, message: pendingMessage(claim.reference, false) };
  }

  let transaction: PaystackTransaction;
  try {
    transaction = await verifyTransaction(claim.reference);
  } catch {
    return { state: "pending", claim, message: pendingMessage(claim.reference, false) };
  }

  if (transaction.status === "success") {
    const valid = validateTransaction(transaction, claim.reference, claim.email);
    if ("error" in valid) return { state: "failed", error: valid.error };
    try {
      const result = await markVerifiedAndIssue(claim, transaction, {
        source: "paystack_api",
        actorId: null,
        event,
      });
      return { state: "issued", claim: result.claim, pass: result.pass };
    } catch (error) {
      return {
        state: "failed",
        error: error instanceof AppError ? error.message : "We could not issue your QR pass. Please try again.",
      };
    }
  }

  if (FAILED_PAYSTACK_STATUSES.includes(transaction.status)) {
    const admin = requireAdminClient();
    await admin
      .from("shop_claims")
      .update({
        status: "rejected",
        rejection_reason: `Paystack reports payment ${transaction.status}`,
      })
      .eq("id", claim.id)
      .eq("status", "pending");
    return {
      state: "failed",
      error: "Paystack shows that payment was not successful. Check the reference on your receipt and try again.",
    };
  }

  return { state: "pending", claim, message: pendingMessage(claim.reference, true) };
}

type ClaimRow = Omit<
  ShopClaimRecord,
  | "id"
  | "created_at"
  | "updated_at"
  | "rejection_reason"
  | "verified_at"
  | "verified_by"
  | "verification_source"
> & {
  status: ShopClaimRecord["status"];
  verification_source?: string | null;
  verified_at?: string | null;
  verified_by?: string | null;
  rejection_reason?: string | null;
};

async function insertClaim(
  admin: AdminClient,
  row: ClaimRow,
): Promise<{ ok: true; claim: ShopClaimRecord } | { ok: false; duplicate: boolean }> {
  const { data, error } = await admin
    .from("shop_claims")
    .insert(row)
    .select("*")
    .single<ShopClaimRecord>();
  if (!error && data) return { ok: true, claim: data };
  if (error?.code === "23505") return { ok: false, duplicate: true };
  return { ok: false, duplicate: false };
}

async function handleExistingClaim(
  existing: ShopClaimRecord,
  input: ShopClaimInput,
  event: EventRecord | null,
  reference: string,
): Promise<ClaimShopPassResult> {
  if (!sameEmail(existing.email, input.email)) {
    return {
      ok: false,
      error:
        "That payment reference has already been submitted. Use the same email address, or contact the organiser with your receipt.",
    };
  }
  if (existing.status === "rejected") {
    return {
      ok: false,
      error: "That payment claim was declined. Please contact the organiser with your receipt.",
    };
  }
  if (existing.status === "verified") {
    const pass = await ensurePassForClaim(existing, event);
    return { ok: true, status: "issued", passUrl: shopPassPath(pass), ticketCode: pass.ticket_code };
  }

  const outcome = await tryVerifyClaim(existing, event);
  if (outcome.state === "issued") {
    return {
      ok: true,
      status: "issued",
      passUrl: shopPassPath(outcome.pass),
      ticketCode: outcome.pass.ticket_code,
    };
  }
  if (outcome.state === "failed") return { ok: false, error: outcome.error };
  return { ok: true, status: "pending", reference, message: outcome.message };
}

async function resolvePaymentWindow(
  event: EventRecord | null,
  windowId: string,
): Promise<PaymentWindow | null> {
  const content = mergeContent(event?.content);
  return content.tickets.paymentWindows.find((item) => item.id === windowId) ?? null;
}

/**
 * Public claim flow: verify a Paystack Shop reference, issue a QR pass, or save
 * a pending claim for the organiser when Paystack cannot confirm immediately.
 */
export async function submitShopClaim(
  rawInput: unknown,
  meta?: { ip?: string },
): Promise<ClaimShopPassResult> {
  const admin = createAdminClient();
  if (!admin) {
    return {
      ok: false,
      error: "QR pass issuing is not configured yet. Please contact the organiser with your Paystack receipt.",
    };
  }

  const parsed = shopClaimSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your details and try again." };
  }
  const input = parsed.data;
  const reference = input.reference;
  const email = input.email.trim().toLowerCase();

  const event = await getEventRecord().catch(() => null);
  const window = await resolvePaymentWindow(event, input.windowId);
  if (!window) {
    return { ok: false, error: "Choose one of the current payment windows." };
  }

  const { data: existing, error: lookupError } = await admin
    .from("shop_claims")
    .select("*")
    .eq("reference", reference)
    .maybeSingle<ShopClaimRecord>();
  if (lookupError) {
    return { ok: false, error: "We could not check that reference. Please try again." };
  }
  if (existing) {
    return handleExistingClaim(existing, { ...input, email }, event, reference);
  }

  let transaction: PaystackTransaction | null = null;
  if (isPaystackConfigured) {
    try {
      transaction = await verifyTransaction(reference);
    } catch {
      transaction = null;
    }
  }

  if (transaction && FAILED_PAYSTACK_STATUSES.includes(transaction.status)) {
    return {
      ok: false,
      error: "Paystack shows that payment was not successful. Check the reference on your receipt and try again.",
    };
  }

  if (transaction && transaction.status === "success") {
    const valid = validateTransaction(transaction, reference, email);
    if ("error" in valid) return { ok: false, error: valid.error };

    const inserted = await insertClaim(admin, {
      reference,
      provider_transaction_id: String(transaction.id),
      window_id: window.id,
      window_label: window.label,
      full_name: input.fullName,
      email,
      phone: input.phone,
      amount_kobo: valid.amountKobo,
      currency: transaction.currency ?? "NGN",
      channel: transaction.channel ?? null,
      status: "verified",
      verification_source: "paystack_api",
      verified_at: new Date().toISOString(),
      verified_by: null,
      rejection_reason: null,
      provider_payload: transaction as unknown as Record<string, unknown>,
    });

    if (!inserted.ok) {
      if (inserted.duplicate) {
        const { data: raced } = await admin
          .from("shop_claims")
          .select("*")
          .eq("reference", reference)
          .maybeSingle<ShopClaimRecord>();
        if (raced) return handleExistingClaim(raced, { ...input, email }, event, reference);
        return { ok: false, error: "That payment has already been claimed. Please contact the organiser." };
      }
      return { ok: false, error: "We could not save your claim. Please try again." };
    }

    const pass = await ensurePassForClaim(inserted.claim, event);
    await writeAudit({
      action: "shop_claim.verified",
      entity: "shop_claim",
      entityId: inserted.claim.id,
      metadata: {
        source: "paystack_api",
        reference,
        window_id: window.id,
        amount_kobo: valid.amountKobo,
      },
      ip: meta?.ip ?? null,
    });
    return {
      ok: true,
      status: "issued",
      passUrl: shopPassPath(pass),
      ticketCode: pass.ticket_code,
    };
  }

  const amount = transaction ? Number(transaction.amount) : NaN;
  const inserted = await insertClaim(admin, {
    reference,
    provider_transaction_id: transaction?.id ? String(transaction.id) : null,
    window_id: window.id,
    window_label: window.label,
    full_name: input.fullName,
    email,
    phone: input.phone,
    amount_kobo: Number.isInteger(amount) && amount > 0 ? amount : null,
    currency: transaction?.currency ?? "NGN",
    channel: transaction?.channel ?? null,
    status: "pending",
    verification_source: null,
    verified_at: null,
    verified_by: null,
    rejection_reason: null,
    provider_payload: transaction ? (transaction as unknown as Record<string, unknown>) : null,
  });

  if (!inserted.ok) {
    if (inserted.duplicate) {
      const { data: raced } = await admin
        .from("shop_claims")
        .select("*")
        .eq("reference", reference)
        .maybeSingle<ShopClaimRecord>();
      if (raced) return handleExistingClaim(raced, { ...input, email }, event, reference);
      return { ok: false, error: "That payment has already been submitted. Please contact the organiser." };
    }
    return { ok: false, error: "We could not save your claim. Please try again." };
  }

  try {
    await sendShopClaimPendingEmail(inserted.claim);
  } catch {
    // The claim is saved; the admin queue still shows it.
  }

  return {
    ok: true,
    status: "pending",
    reference,
    message: pendingMessage(reference, Boolean(transaction)),
  };
}

/** Public pass lookup by the unguessable token in /pass/[token]. */
export async function getShopPassByToken(token: string): Promise<ShopPassView | null> {
  if (!/^[a-f0-9]{64}$/i.test(token)) return null;
  const admin = createAdminClient();
  if (!admin) return null;

  const { data: pass } = await admin
    .from("shop_passes")
    .select("*")
    .eq("qr_token", token.toLowerCase())
    .maybeSingle<ShopPassRecord>();
  if (!pass) return null;

  const [{ data: claim }, { data: event }] = await Promise.all([
    admin.from("shop_claims").select("*").eq("id", pass.claim_id).maybeSingle<ShopClaimRecord>(),
    admin.from("events").select("*").eq("id", pass.event_id).maybeSingle<EventRecord>(),
  ]);
  if (!claim || !event) return null;
  return { pass, claim, event };
}

/** Paystack webhook fallback: settle a pending payment-window claim when Paystack confirms it. */
export async function handleShopPaymentWebhook(
  reference: string,
): Promise<"ignored" | "issued" | "pending" | "failed"> {
  const admin = createAdminClient();
  if (!admin) return "ignored";
  const { data: claim } = await admin
    .from("shop_claims")
    .select("*")
    .eq("reference", reference)
    .maybeSingle<ShopClaimRecord>();
  if (!claim || claim.status !== "pending") return "ignored";
  const outcome = await tryVerifyClaim(claim);
  return outcome.state;
}

// ── Admin actions ───────────────────────────────────────────────────────

export async function verifyShopClaimAsAdmin(
  claimId: string,
  actorId: string,
): Promise<ShopClaimAdminResult> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Supabase is not configured." };
  const { data: claim } = await admin
    .from("shop_claims")
    .select("*")
    .eq("id", claimId)
    .maybeSingle<ShopClaimRecord>();
  if (!claim) return { ok: false, error: "Claim not found." };

  const event = await getEventRecord().catch(() => null);
  if (claim.status === "verified") {
    const pass = await ensurePassForClaim(claim, event);
    return {
      ok: true,
      message: "This claim is already verified. The QR pass is live.",
      passUrl: shopPassPath(pass),
      ticketCode: pass.ticket_code,
    };
  }
  if (claim.status === "rejected") {
    return { ok: false, error: "This claim was declined. Approve it manually only after checking Paystack." };
  }
  if (!isPaystackConfigured) {
    return {
      ok: false,
      error: "Paystack is not configured. Check your Paystack dashboard and approve the claim manually.",
    };
  }

  let transaction: PaystackTransaction;
  try {
    transaction = await verifyTransaction(claim.reference);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof AppError ? error.message : "Paystack could not verify that reference.",
    };
  }
  if (transaction.status !== "success") {
    return {
      ok: false,
      error: `Paystack reports this payment as ${transaction.status}${transaction.gateway_response ? ` (${transaction.gateway_response})` : ""}.`,
    };
  }
  const valid = validateTransaction(transaction, claim.reference, claim.email);
  if ("error" in valid) {
    return {
      ok: false,
      error: `${valid.error} You can still approve manually if you have checked the payment in Paystack.`,
    };
  }

  const result = await markVerifiedAndIssue(claim, transaction, {
    source: "paystack_api",
    actorId,
    event,
  });
  await writeAudit({
    actorId,
    action: "shop_claim.verified",
    entity: "shop_claim",
    entityId: claim.id,
    metadata: { source: "paystack_api", reference: claim.reference, amount_kobo: valid.amountKobo },
  });
  return {
    ok: true,
    message: "Payment verified with Paystack. QR pass issued and emailed to the customer.",
    passUrl: shopPassPath(result.pass),
    ticketCode: result.pass.ticket_code,
  };
}

export async function approveShopClaimAsAdmin(
  claimId: string,
  actorId: string,
): Promise<ShopClaimAdminResult> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Supabase is not configured." };
  const { data: claim } = await admin
    .from("shop_claims")
    .select("*")
    .eq("id", claimId)
    .maybeSingle<ShopClaimRecord>();
  if (!claim) return { ok: false, error: "Claim not found." };
  if (claim.status === "rejected") {
    return { ok: false, error: "This claim was declined. It cannot be approved online." };
  }

  const event = await getEventRecord().catch(() => null);
  if (claim.status === "verified") {
    const pass = await ensurePassForClaim(claim, event);
    return {
      ok: true,
      message: "This claim is already verified. The QR pass is live.",
      passUrl: shopPassPath(pass),
      ticketCode: pass.ticket_code,
    };
  }

  const result = await markVerifiedAndIssue(claim, null, {
    source: "admin",
    actorId,
    event,
  });
  await writeAudit({
    actorId,
    action: "shop_claim.approved",
    entity: "shop_claim",
    entityId: claim.id,
    metadata: { reference: claim.reference, window_id: claim.window_id, amount_kobo: claim.amount_kobo },
  });
  return {
    ok: true,
    message: "Claim approved. QR pass issued and emailed to the customer.",
    passUrl: shopPassPath(result.pass),
    ticketCode: result.pass.ticket_code,
  };
}

export async function rejectShopClaimAsAdmin(
  claimId: string,
  actorId: string,
  reason: string,
): Promise<ShopClaimAdminResult> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Supabase is not configured." };
  const { data: claim } = await admin
    .from("shop_claims")
    .select("*")
    .eq("id", claimId)
    .maybeSingle<ShopClaimRecord>();
  if (!claim) return { ok: false, error: "Claim not found." };
  if (claim.status !== "pending") {
    return { ok: false, error: "Only pending claims can be declined." };
  }

  const note = reason.trim().slice(0, 500) || "Declined by organiser";
  const { error } = await admin
    .from("shop_claims")
    .update({ status: "rejected", rejection_reason: note })
    .eq("id", claim.id)
    .eq("status", "pending");
  if (error) return { ok: false, error: "Could not decline this claim." };

  await writeAudit({
    actorId,
    action: "shop_claim.rejected",
    entity: "shop_claim",
    entityId: claim.id,
    metadata: { reference: claim.reference, reason: note },
  });
  return { ok: true, message: "Claim declined. No QR pass was issued." };
}
