import { NextResponse, type NextRequest } from "next/server";
import { verifyWebhookSignature } from "@/lib/paystack";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyAndApplyPayment } from "@/lib/orders";
import { sendPostPaymentEmails } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: {
    event?: string;
    data?: {
      id?: number | string;
      reference?: string;
      status?: string;
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  }

  const eventName = payload.event ?? "unknown";
  const transactionId = payload.data?.id ?? payload.data?.reference ?? "unknown";
  const eventId = `${eventName}:${transactionId}`;

  await admin
    .from("webhook_events")
    .upsert(
      {
        provider: "paystack",
        event_id: eventId,
        event_type: eventName,
        payload,
        status: "received",
      },
      { onConflict: "provider,event_id", ignoreDuplicates: true },
    );

  if (eventName !== "charge.success") {
    await admin
      .from("webhook_events")
      .update({ status: "ignored", processed_at: new Date().toISOString() })
      .eq("provider", "paystack")
      .eq("event_id", eventId);
    return NextResponse.json({ received: true });
  }

  const reference = payload.data?.reference;
  if (!reference) {
    await admin
      .from("webhook_events")
      .update({
        status: "failed",
        error: "charge.success without a reference",
        processed_at: new Date().toISOString(),
      })
      .eq("provider", "paystack")
      .eq("event_id", eventId);
    return NextResponse.json({ received: true });
  }

  try {
    // Never trust the webhook body for amounts. Re-verify with Paystack.
    const outcome = await verifyAndApplyPayment(reference);
    await sendPostPaymentEmails(reference);

    await admin
      .from("webhook_events")
      .update({
        status: "processed",
        processed_at: new Date().toISOString(),
        error: null,
      })
      .eq("provider", "paystack")
      .eq("event_id", eventId);

    return NextResponse.json({ received: true, outcome: outcome.status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed";
    await admin
      .from("webhook_events")
      .update({
        status: "failed",
        error: message.slice(0, 1000),
        processed_at: new Date().toISOString(),
      })
      .eq("provider", "paystack")
      .eq("event_id", eventId);

    // Non-2xx asks Paystack to retry. The payment RPC is idempotent.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
