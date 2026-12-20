"use server";

import { revalidatePath } from "next/cache";
import { getAuthSession } from "@/lib/auth";
import { generateOrderReference } from "@/lib/codes";
import { AppError, errorMessage } from "@/lib/errors";
import { getTicketTypeForCheckout } from "@/lib/event";
import { buildFixedInstallmentSchedule, InstallmentPlanError } from "@/lib/installments";
import { notifyOrderCreated } from "@/lib/notifications";
import { beginPaymentForOrder, hydrateOrder } from "@/lib/orders";
import { checkRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CheckoutActionResult, PaymentActionResult, SimpleActionResult } from "@/lib/action-types";
import type { OrderRecord } from "@/lib/types";
import { checkoutSchema, profileSchema } from "@/lib/validation";

function friendlyOrderError(message: string): string {
  if (message.includes("SOLD_OUT")) return "That category has just sold out.";
  if (message.includes("SEATS_UNAVAILABLE")) {
    return "Those seats were taken while you were checking out. Please try again.";
  }
  if (message.includes("EVENT_NOT_ON_SALE")) return "Admissions are not open yet.";
  if (message.includes("INSTALLMENTS_DISABLED")) return "Installment plans are not available for this event.";
  if (message.includes("INSTALLMENTS_UNAVAILABLE")) return "Installment plans are not available for this category.";
  if (message.includes("TICKET_TYPE_INACTIVE")) return "That category is no longer on sale.";
  if (message.includes("INSTALLMENT_AMOUNT_INVALID") || message.includes("INSTALLMENT_TOTAL") || message.includes("INSTALLMENT_COUNT")) {
    return "The installment schedule did not match the category price. Please refresh and try again.";
  }
  if (message.includes("INSTALLMENT_DUE_AFTER_CUTOFF") || message.includes("INSTALLMENT_PAST_DUE")) {
    return "The installment dates no longer fit before the event. Please contact us.";
  }
  if (message.includes("ATTENDEE_") || message.includes("ORDER_QUANTITY")) {
    return "Check the attendee names, emails and phone numbers.";
  }
  if (message.includes("duplicate key")) {
    return "We could not hold those seats just now. Please submit again.";
  }
  return errorMessage(message);
}

export async function startCheckout(input: unknown): Promise<CheckoutActionResult> {
  const session = await getAuthSession();
  if (!session) {
    return { ok: false, error: "Sign in to continue to payment." };
  }

  const allowed = await checkRateLimit(`checkout:${session.user.id}`, 6, 60);
  if (!allowed) return { ok: false, error: "Too many attempts. Wait a minute and try again." };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: first?.message ?? "Check your details and try again." };
  }
  const data = parsed.data;
  if (data.attendees.length !== data.quantity) {
    return { ok: false, error: "Add details for every seat in your order." };
  }

  const found = await getTicketTypeForCheckout(data.ticketTypeId);
  if (!found) return { ok: false, error: "That ticket category is no longer available." };
  const { event, ticketType } = found;

  if (data.plan === "installment") {
    if (!event.installments_enabled) {
      return { ok: false, error: "Installment plans are not enabled for this event." };
    }
    if (
      !ticketType.installment_total_kobo ||
      !ticketType.installment_count ||
      ticketType.installment_count < 2
    ) {
      return { ok: false, error: "Installment plans are not available for this category." };
    }
  }

  const unitTotalKobo =
    data.plan === "installment"
      ? (ticketType.installment_total_kobo as number)
      : ticketType.price_kobo;
  const totalKobo = unitTotalKobo * data.quantity;
  if (totalKobo <= 0) {
    return { ok: false, error: "This category is not priced correctly. Please contact us." };
  }

  let installments: { sequence: number; amount_due_kobo: number; due_date: string }[] = [];
  let firstPaymentKobo = totalKobo;

  if (data.plan === "installment") {
    try {
      const schedule = buildFixedInstallmentSchedule({
        totalKobo,
        count: ticketType.installment_count as number,
        intervalDays: event.installment_interval_days,
        eventDate: event.event_date,
        finalDueDaysBefore: event.installment_final_due_days_before,
      });
      installments = schedule.map((item) => ({
        sequence: item.sequence,
        amount_due_kobo: item.amountDueKobo,
        due_date: item.dueDate,
      }));
      firstPaymentKobo = schedule[0]?.amountDueKobo ?? totalKobo;
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof InstallmentPlanError
            ? error.message
            : "Could not build an installment plan for this order.",
      };
    }
  }

  const admin = createAdminClient();
  if (!admin) {
    return { ok: false, error: "Ticketing is not configured yet. Add your Supabase credentials." };
  }

  let order: OrderRecord | null = null;
  let lastError = "";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const reference = generateOrderReference();
    const { data: created, error } = await admin.rpc("create_ticket_order", {
      p_user_id: session.user.id,
      p_event_id: event.id,
      p_ticket_type_id: ticketType.id,
      p_quantity: data.quantity,
      p_plan: data.plan,
      p_attendees: data.attendees.map((attendee) => ({
        full_name: attendee.fullName,
        email: attendee.email,
        phone: attendee.phone,
      })),
      p_installments: installments,
      p_reference: reference,
      p_reservation_minutes: event.reservation_minutes,
    });

    if (!error && created) {
      order = created as OrderRecord;
      break;
    }
    lastError = error?.message ?? "Unknown order error";
    if (!lastError.includes("duplicate key")) break;
  }

  if (!order) {
    return { ok: false, error: friendlyOrderError(lastError) };
  }

  const detailed = await hydrateOrder(order);
  try {
    await notifyOrderCreated(detailed, firstPaymentKobo);
  } catch {
    // email is best-effort
  }

  revalidatePath("/account");
  revalidatePath("/admin");

  try {
    const payment = await beginPaymentForOrder(order.id, session.user.id);
    return {
      ok: true,
      orderId: order.id,
      orderReference: order.reference,
      authorizationUrl: payment.authorizationUrl,
    };
  } catch (error) {
    const warning =
      error instanceof AppError
        ? error.message
        : "Your seats are held, but the payment page could not open. Open the order and try again.";
    return {
      ok: true,
      orderId: order.id,
      orderReference: order.reference,
      authorizationUrl: null,
      warning,
    };
  }
}

export async function beginOrderPaymentAction(orderId: string): Promise<PaymentActionResult> {
  const session = await getAuthSession();
  if (!session) return { ok: false, error: "Sign in again to pay." };

  const allowed = await checkRateLimit(`pay:${session.user.id}`, 8, 60);
  if (!allowed) return { ok: false, error: "Too many attempts. Wait a minute and try again." };

  try {
    const payment = await beginPaymentForOrder(orderId, session.user.id);
    return { ok: true, authorizationUrl: payment.authorizationUrl, reference: payment.reference };
  } catch (error) {
    return { ok: false, error: errorMessage(error, "Could not open the payment page.") };
  }
}

export async function cancelUnpaidOrderAction(orderId: string): Promise<SimpleActionResult> {
  const session = await getAuthSession();
  if (!session) return { ok: false, error: "Sign in again." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Ticketing is not configured." };

  const { data: order } = await admin
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", session.user.id)
    .maybeSingle<OrderRecord>();
  if (!order) return { ok: false, error: "Order not found." };
  if (order.status !== "pending" || order.amount_paid_kobo > 0) {
    return { ok: false, error: "This order cannot be cancelled online. Contact the organiser." };
  }

  const { error } = await admin.rpc("cancel_order", {
    p_order_id: order.id,
    p_actor_id: session.user.id,
    p_reason: "Cancelled by attendee before payment",
  });
  if (error) return { ok: false, error: "Could not cancel the order." };

  revalidatePath("/account");
  revalidatePath(`/account/orders/${order.id}`);
  return { ok: true, message: "The seats have been released." };
}

export async function updateProfileAction(input: {
  fullName: string;
  phone: string;
}): Promise<SimpleActionResult> {
  const session = await getAuthSession();
  if (!session) return { ok: false, error: "Sign in again." };

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your details." };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Ticketing is not configured." };

  const { error } = await admin
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone })
    .eq("id", session.user.id);
  if (error) return { ok: false, error: "Could not save your profile." };

  revalidatePath("/account");
  revalidatePath("/account/profile");
  return { ok: true, message: "Profile saved." };
}
