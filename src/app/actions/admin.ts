"use server";

import { revalidatePath } from "next/cache";
import { getAuthSession } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { AppError, errorMessage } from "@/lib/errors";
import { generateManualReference } from "@/lib/codes";
import { sendOrderClosedEmail, sendPostPaymentEmails, resendOrderTickets } from "@/lib/notifications";
import { refundTransaction } from "@/lib/paystack";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SimpleActionResult } from "@/lib/action-types";
import type { EventRecord, OrderRecord, PaymentRecord, TicketTypeRecord } from "@/lib/types";
import {
  contentSchema,
  eventSettingsSchema,
  ticketTypeSchema,
} from "@/lib/validation";

async function adminSession() {
  const session = await getAuthSession();
  if (!session || session.profile.role !== "admin") {
    throw new AppError("Administrator access required.", { status: 403 });
  }
  return session;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "admission"
  );
}

function refreshAdminPaths() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/tickets");
  revalidatePath("/admin/orders");
  revalidatePath("/account");
}

async function currentEvent(): Promise<EventRecord> {
  const admin = createAdminClient();
  if (!admin) throw new AppError("Ticketing is not configured.");
  const { data } = await admin
    .from("events")
    .select("*")
    .eq("slug", process.env.NEXT_PUBLIC_EVENT_SLUG || "art-fiesta-at-10")
    .maybeSingle<EventRecord>();
  if (!data) throw new AppError("Event not found.");
  return data;
}

// ── Ticket categories ───────────────────────────────────────────────────

export async function createTicketTypeAction(input: {
  name: string;
  priceKobo: number;
  installmentTotalKobo?: number | null;
  installmentCount?: number | null;
  capacity: number;
  description: string;
  benefits: string[];
  isActive: boolean;
  sortOrder: number;
}): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const parsed = ticketTypeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the category details." };
    }
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };
    const event = await currentEvent();

    if (parsed.data.capacity > event.capacity) {
      return { ok: false, error: `Capacity cannot exceed the venue's ${event.capacity} seats.` };
    }

    const { data: existing } = await admin
      .from("ticket_types")
      .select("slug")
      .eq("event_id", event.id);
    const slugs = new Set((existing ?? []).map((row) => row.slug as string));
    let slug = slugify(parsed.data.name);
    if (slugs.has(slug)) slug = `${slug}-${Math.random().toString(36).slice(2, 5)}`;

    const installmentTotalKobo =
      parsed.data.installmentTotalKobo != null && parsed.data.installmentTotalKobo > 0
        ? parsed.data.installmentTotalKobo
        : null;
    const installmentCount = installmentTotalKobo ? (parsed.data.installmentCount ?? null) : null;

    const { error } = await admin.from("ticket_types").insert({
      event_id: event.id,
      name: parsed.data.name,
      slug,
      price_kobo: parsed.data.priceKobo,
      installment_total_kobo: installmentTotalKobo,
      installment_count: installmentCount,
      capacity: parsed.data.capacity,
      description: parsed.data.description || null,
      benefits: parsed.data.benefits,
      is_active: parsed.data.isActive,
      sort_order: parsed.data.sortOrder,
    });
    if (error) return { ok: false, error: "Could not create the category." };

    await writeAudit({
      actorId: session.profile.id,
      action: "ticket_type.created",
      entity: "ticket_type",
      metadata: {
        name: parsed.data.name,
        price_kobo: parsed.data.priceKobo,
        installment_total_kobo: installmentTotalKobo,
        installment_count: installmentCount,
        capacity: parsed.data.capacity,
      },
    });
    refreshAdminPaths();
    return { ok: true, message: "Ticket category created." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not create the category.") };
  }
}

export async function updateTicketTypeAction(
  id: string,
  input: {
    name: string;
    priceKobo: number;
    installmentTotalKobo?: number | null;
    installmentCount?: number | null;
    capacity: number;
    description: string;
    benefits: string[];
    isActive: boolean;
    sortOrder: number;
  },
): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const parsed = ticketTypeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the category details." };
    }
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };
    const event = await currentEvent();

    const { data: type } = await admin
      .from("ticket_types")
      .select("*")
      .eq("id", id)
      .eq("event_id", event.id)
      .maybeSingle<TicketTypeRecord>();
    if (!type) return { ok: false, error: "Category not found." };

    const { data: orders } = await admin
      .from("orders")
      .select("quantity,status")
      .eq("ticket_type_id", id)
      .in("status", ["pending", "partially_paid", "paid"]);
    const committed = (orders ?? []).reduce((acc, row) => acc + Number(row.quantity), 0);
    if (parsed.data.capacity < committed) {
      return { ok: false, error: `Capacity cannot be below the ${committed} seats already committed.` };
    }
    if (parsed.data.capacity > event.capacity) {
      return { ok: false, error: `Capacity cannot exceed the venue's ${event.capacity} seats.` };
    }

    const installmentTotalKobo =
      parsed.data.installmentTotalKobo != null && parsed.data.installmentTotalKobo > 0
        ? parsed.data.installmentTotalKobo
        : null;
    const installmentCount = installmentTotalKobo ? (parsed.data.installmentCount ?? null) : null;

    const { error } = await admin
      .from("ticket_types")
      .update({
        name: parsed.data.name,
        price_kobo: parsed.data.priceKobo,
        installment_total_kobo: installmentTotalKobo,
        installment_count: installmentCount,
        capacity: parsed.data.capacity,
        description: parsed.data.description || null,
        benefits: parsed.data.benefits,
        is_active: parsed.data.isActive,
        sort_order: parsed.data.sortOrder,
      })
      .eq("id", id);
    if (error) return { ok: false, error: "Could not save the category." };

    await writeAudit({
      actorId: session.profile.id,
      action: "ticket_type.updated",
      entity: "ticket_type",
      entityId: id,
      metadata: {
        price_kobo: parsed.data.priceKobo,
        installment_total_kobo: installmentTotalKobo,
        installment_count: installmentCount,
        capacity: parsed.data.capacity,
        active: parsed.data.isActive,
      },
    });
    refreshAdminPaths();
    return { ok: true, message: "Category saved." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not save the category.") };
  }
}

export async function toggleTicketTypeAction(id: string, isActive: boolean): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };
    const { error } = await admin.from("ticket_types").update({ is_active: isActive }).eq("id", id);
    if (error) return { ok: false, error: "Could not update the category." };
    await writeAudit({
      actorId: session.profile.id,
      action: isActive ? "ticket_type.activated" : "ticket_type.paused",
      entity: "ticket_type",
      entityId: id,
    });
    refreshAdminPaths();
    return { ok: true, message: isActive ? "Category is on sale." : "Category paused." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not update the category.") };
  }
}

// ── Event settings ──────────────────────────────────────────────────────

export async function updateEventSettingsAction(input: {
  name: string;
  eventDate: string;
  venue: string;
  address: string;
  city: string;
  description: string;
  capacity: number;
  installmentsEnabled: boolean;
  initialPercent: number;
  installmentCount: number;
  intervalDays: number;
  finalDueDaysBefore: number;
  graceDays: number;
  reservationMinutes: number;
  latePolicy: string;
}): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const parsed = eventSettingsSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the event settings." };
    }
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };
    const event = await currentEvent();

    let dateValue = parsed.data.eventDate;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dateValue)) {
      dateValue = `${dateValue}:00+01:00`;
    }
    const eventDate = new Date(dateValue);
    if (Number.isNaN(eventDate.getTime())) {
      return { ok: false, error: "Enter a valid event date and time." };
    }

    if (parsed.data.capacity > 650) {
      return { ok: false, error: "Seat generation supports up to 650 seats." };
    }
    if (parsed.data.capacity < event.capacity) {
      return { ok: false, error: "Capacity cannot be reduced once seats exist. Keep the current capacity." };
    }

    if (parsed.data.capacity > event.capacity) {
      const { error: seatError } = await admin.rpc("generate_event_seats", {
        p_event_id: event.id,
        p_capacity: parsed.data.capacity,
      });
      if (seatError) return { ok: false, error: "Could not add the extra seats." };
    }

    const { error } = await admin
      .from("events")
      .update({
        name: parsed.data.name,
        event_date: eventDate.toISOString(),
        venue: parsed.data.venue || null,
        address: parsed.data.address || null,
        city: parsed.data.city || "Warri, Delta State",
        description: parsed.data.description || null,
        capacity: parsed.data.capacity,
        installments_enabled: parsed.data.installmentsEnabled,
        installment_initial_percent: parsed.data.initialPercent,
        installment_count: parsed.data.installmentCount,
        installment_interval_days: parsed.data.intervalDays,
        installment_final_due_days_before: parsed.data.finalDueDaysBefore,
        installment_grace_days: parsed.data.graceDays,
        reservation_minutes: parsed.data.reservationMinutes,
        late_policy: parsed.data.latePolicy || null,
      })
      .eq("id", event.id);
    if (error) return { ok: false, error: "Could not save the event settings." };

    await writeAudit({
      actorId: session.profile.id,
      action: "event.updated",
      entity: "event",
      entityId: event.id,
      metadata: { capacity: parsed.data.capacity, event_date: eventDate.toISOString() },
    });
    refreshAdminPaths();
    return { ok: true, message: "Event settings saved." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not save the event settings.") };
  }
}

export async function setEventStatusAction(
  status: "draft" | "published" | "archived",
): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };
    const event = await currentEvent();
    const { error } = await admin.from("events").update({ status }).eq("id", event.id);
    if (error) return { ok: false, error: "Could not change the event status." };
    await writeAudit({
      actorId: session.profile.id,
      action: "event.status",
      entity: "event",
      entityId: event.id,
      metadata: { status },
    });
    refreshAdminPaths();
    return { ok: true, message: status === "published" ? "Site is live." : `Event set to ${status}.` };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not change the status.") };
  }
}

export async function saveContentAction(content: unknown): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const parsed = contentSchema.safeParse(content);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return {
        ok: false,
        error: issue ? `${issue.path.join(".")}: ${issue.message}` : "The content has an invalid field.",
      };
    }
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };
    const event = await currentEvent();
    const { error } = await admin.from("events").update({ content: parsed.data }).eq("id", event.id);
    if (error) return { ok: false, error: "Could not save the site content." };
    await writeAudit({
      actorId: session.profile.id,
      action: "content.updated",
      entity: "event",
      entityId: event.id,
      metadata: { archive_items: parsed.data.archive.items.length },
    });
    refreshAdminPaths();
    return { ok: true, message: "Site content published." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not save the site content.") };
  }
}

// ── Orders: manual payments, refunds, cancellation ─────────────────────

export async function recordManualPaymentAction(input: {
  orderId: string;
  amountKobo: number;
  bankReference: string;
  note: string;
}): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    if (!Number.isInteger(input.amountKobo) || input.amountKobo <= 0) {
      return { ok: false, error: "Enter a valid amount." };
    }
    if (input.bankReference.trim().length < 3) {
      return { ok: false, error: "Enter the bank transfer reference." };
    }
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };

    const { data: order } = await admin
      .from("orders")
      .select("*")
      .eq("id", input.orderId)
      .maybeSingle<OrderRecord>();
    if (!order) return { ok: false, error: "Order not found." };
    if (!["pending", "partially_paid"].includes(order.status)) {
      return { ok: false, error: "This order is not open for a payment." };
    }
    const outstanding = order.total_amount_kobo - order.amount_paid_kobo;
    if (input.amountKobo > outstanding) {
      return { ok: false, error: `The outstanding balance is ${(outstanding / 100).toLocaleString("en-NG", { style: "currency", currency: "NGN" })}.` };
    }

    const reference = generateManualReference();
    // A bank transfer is being recorded instead of a live checkout. Retire
    // any stale pending online attempt so the unique pending index can accept
    // the manual row.
    await admin
      .from("payments")
      .update({ status: "abandoned" })
      .eq("order_id", order.id)
      .eq("status", "pending");

    const { error: insertError } = await admin.from("payments").insert({
      order_id: order.id,
      user_id: order.user_id,
      reference,
      provider: "manual",
      amount_kobo: input.amountKobo,
      currency: "NGN",
      purpose: "balance",
      status: "pending",
      payment_method: "bank_transfer",
    });
    if (insertError) return { ok: false, error: "Could not record the payment." };

    const { error: applyError } = await admin.rpc("apply_payment", {
      p_reference: reference,
      p_provider_transaction_id: `manual:${input.bankReference.trim()}`,
      p_amount_kobo: input.amountKobo,
      p_channel: "bank_transfer",
      p_currency: "NGN",
      p_paid_at: new Date().toISOString(),
      p_provider_payload: {
        manual: true,
        bank_reference: input.bankReference.trim(),
        note: input.note.trim(),
        recorded_by: session.profile.id,
      },
    });
    if (applyError) {
      await admin.from("payments").update({ status: "abandoned" }).eq("reference", reference);
      return { ok: false, error: errorMessage(applyError.message, "Could not apply the payment.") };
    }

    await writeAudit({
      actorId: session.profile.id,
      action: "payment.manual_recorded",
      entity: "order",
      entityId: order.id,
      metadata: {
        amount_kobo: input.amountKobo,
        bank_reference: input.bankReference.trim(),
        note: input.note.trim(),
      },
    });
    try {
      await sendPostPaymentEmails(reference);
    } catch {
      // best-effort
    }
    refreshAdminPaths();
    revalidatePath(`/account/orders/${order.id}`);
    return { ok: true, message: "Payment recorded. Tickets issue automatically when fully paid." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not record the payment.") };
  }
}

/** Initiate a refund through the official Paystack refund API, then record it. */
export async function refundViaPaystackAction(input: {
  orderId: string;
  amountKobo: number;
  note: string;
}): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    if (!Number.isInteger(input.amountKobo) || input.amountKobo <= 0) {
      return { ok: false, error: "Enter a valid refund amount." };
    }
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };

    const { data: order } = await admin
      .from("orders")
      .select("*")
      .eq("id", input.orderId)
      .maybeSingle<OrderRecord>();
    if (!order) return { ok: false, error: "Order not found." };
    const refundable = order.amount_paid_kobo - order.amount_refunded_kobo;
    if (input.amountKobo > refundable) {
      return {
        ok: false,
        error: `At most ${(refundable / 100).toLocaleString("en-NG", { style: "currency", currency: "NGN" })} can be refunded.`,
      };
    }

    const { data: payments } = await admin
      .from("payments")
      .select("*")
      .eq("order_id", order.id)
      .eq("status", "success")
      .eq("provider", "paystack")
      .order("created_at", { ascending: false })
      .returns<PaymentRecord[]>();
    const payment = (payments ?? []).find(
      (row) =>
        Boolean(row.provider_transaction_id || row.reference) &&
        row.amount_kobo - row.refunded_amount_kobo >= input.amountKobo,
    );
    if (!payment) {
      return {
        ok: false,
        error:
          "No single successful Paystack payment covers that amount. Refund each installment separately, or use the manual record form after refunding in Paystack.",
      };
    }

    const refund = await refundTransaction({
      transaction: payment.provider_transaction_id || payment.reference,
      amountKobo: input.amountKobo,
      customerNote: input.note.trim() || undefined,
    });
    const refundReference = `paystack-refund-${refund.id}`;

    const { error: recordError } = await admin.rpc("record_refund", {
      p_order_id: order.id,
      p_actor_id: session.profile.id,
      p_amount_kobo: input.amountKobo,
      p_refund_reference: refundReference,
      p_note: input.note.trim() || null,
    });
    if (recordError) {
      await writeAudit({
        actorId: session.profile.id,
        action: "order.refund_paystack_unrecorded",
        entity: "order",
        entityId: order.id,
        metadata: {
          amount_kobo: input.amountKobo,
          paystack_refund_id: refund.id,
          refund_reference: refundReference,
        },
      });
      return {
        ok: false,
        error: `Paystack accepted the refund (${refundReference}) but it could not be recorded locally. Record it manually with that reference.`,
      };
    }

    await admin
      .from("payments")
      .update({
        refunded_amount_kobo: Math.min(
          payment.amount_kobo,
          payment.refunded_amount_kobo + input.amountKobo,
        ),
        refund_status: refund.status ?? "pending",
        refund_reference: refundReference,
      })
      .eq("id", payment.id);

    await writeAudit({
      actorId: session.profile.id,
      action: "order.refunded_via_paystack",
      entity: "order",
      entityId: order.id,
      metadata: {
        amount_kobo: input.amountKobo,
        refund_reference: refundReference,
        paystack_payment_reference: payment.reference,
      },
    });
    try {
      await sendOrderClosedEmail(order.id, "refund", {
        amountKobo: input.amountKobo,
        reference: refundReference,
        note: input.note.trim() || null,
      });
    } catch {
      // Email is best-effort; the refund is already recorded.
    }
    refreshAdminPaths();
    revalidatePath(`/admin/orders/${order.id}`);
    revalidatePath(`/account/orders/${order.id}`);
    return {
      ok: true,
      message: `Paystack refund initiated (${refundReference}). ${
        order.amount_refunded_kobo + input.amountKobo >= order.amount_paid_kobo
          ? "The order is now fully refunded and its passes are void."
          : "The partial refund has been recorded."
      }`,
    };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Could not initiate the Paystack refund. Check the Paystack keys."),
    };
  }
}

export async function recordRefundAction(input: {
  orderId: string;
  amountKobo: number;
  refundReference: string;
  note: string;
}): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    if (!Number.isInteger(input.amountKobo) || input.amountKobo <= 0) {
      return { ok: false, error: "Enter a valid refund amount." };
    }
    if (input.refundReference.trim().length < 3) {
      return { ok: false, error: "Enter the Paystack refund reference." };
    }
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };

    const { error } = await admin.rpc("record_refund", {
      p_order_id: input.orderId,
      p_actor_id: session.profile.id,
      p_amount_kobo: input.amountKobo,
      p_refund_reference: input.refundReference.trim(),
      p_note: input.note.trim() || null,
    });
    if (error) {
      return { ok: false, error: errorMessage(error.message, "Could not record the refund.") };
    }

    await writeAudit({
      actorId: session.profile.id,
      action: "order.refund_recorded",
      entity: "order",
      entityId: input.orderId,
      metadata: { amount_kobo: input.amountKobo, reference: input.refundReference.trim() },
    });
    try {
      await sendOrderClosedEmail(input.orderId, "refund", {
        amountKobo: input.amountKobo,
        reference: input.refundReference.trim(),
        note: input.note.trim() || null,
      });
    } catch {
      // Email is best-effort.
    }
    refreshAdminPaths();
    revalidatePath(`/account/orders/${input.orderId}`);
    return { ok: true, message: "Refund recorded and access revoked." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not record the refund.") };
  }
}

export async function cancelOrderAdminAction(
  orderId: string,
  reason: string,
): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Ticketing is not configured." };
    const { error } = await admin.rpc("cancel_order", {
      p_order_id: orderId,
      p_actor_id: session.profile.id,
      p_reason: reason.trim() || "Cancelled by organiser",
    });
    if (error) {
      return { ok: false, error: errorMessage(error.message, "Could not cancel the order.") };
    }
    await writeAudit({
      actorId: session.profile.id,
      action: "order.cancelled_by_admin",
      entity: "order",
      entityId: orderId,
      metadata: { reason },
    });
    try {
      await sendOrderClosedEmail(orderId, "cancel", { note: reason.trim() || null });
    } catch {
      // Email is best-effort.
    }
    refreshAdminPaths();
    return { ok: true, message: "Order cancelled and seats released." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not cancel the order.") };
  }
}

export async function resendTicketsAction(orderId: string): Promise<SimpleActionResult> {
  try {
    const session = await adminSession();
    const sent = await resendOrderTickets(orderId);
    if (!sent) return { ok: false, error: "No attendee email could be sent. Is the order fully paid?" };
    await writeAudit({
      actorId: session.profile.id,
      action: "tickets.resent",
      entity: "order",
      entityId: orderId,
    });
    return { ok: true, message: "Passes resent." };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not resend the passes.") };
  }
}
