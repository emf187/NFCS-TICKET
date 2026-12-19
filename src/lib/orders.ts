import "server-only";

import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { generatePaymentReference } from "@/lib/codes";
import { nextInstallmentPayment } from "@/lib/installments";
import { initializeTransaction, verifyTransaction } from "@/lib/paystack";
import { createAdminClient, requireAdminClient } from "@/lib/supabase/admin";
import type {
  AttendeeRecord,
  EventRecord,
  InstallmentRecord,
  OrderRecord,
  OrderWithDetails,
  PaymentRecord,
  TicketPass,
  TicketRecord,
  TicketTypeRecord,
} from "@/lib/types";

interface SeatRow {
  id: string;
  code: string;
}

/** Attach installments, attendees, seats, tickets and payment history. */
export async function hydrateOrder(base: OrderRecord): Promise<OrderWithDetails> {
  const admin = requireAdminClient();
  const [ticketTypeResult, eventResult, attendeesResult, installmentsResult, paymentsResult, ticketsResult] =
    await Promise.all([
      admin.from("ticket_types").select("*").eq("id", base.ticket_type_id).maybeSingle<TicketTypeRecord>(),
      admin.from("events").select("*").eq("id", base.event_id).maybeSingle<EventRecord>(),
      admin.from("attendees").select("*").eq("order_id", base.id).order("created_at").returns<AttendeeRecord[]>(),
      admin.from("installments").select("*").eq("order_id", base.id).order("sequence").returns<InstallmentRecord[]>(),
      admin.from("payments").select("*").eq("order_id", base.id).order("created_at", { ascending: false }).returns<PaymentRecord[]>(),
      admin.from("tickets").select("*").eq("order_id", base.id).returns<TicketRecord[]>(),
    ]);

  const attendees = attendeesResult.data ?? [];
  const seatIds = attendees.map((attendee) => attendee.seat_id);
  const seats = seatIds.length
    ? (await admin.from("seats").select("id, code").in("id", seatIds).returns<SeatRow[]>()).data ?? []
    : [];
  const seatMap = new Map(seats.map((seat) => [seat.id, seat.code]));
  const ticketMap = new Map((ticketsResult.data ?? []).map((ticket) => [ticket.attendee_id, ticket]));

  return {
    ...base,
    ticket_type: ticketTypeResult.data
      ? {
          id: ticketTypeResult.data.id,
          name: ticketTypeResult.data.name,
          slug: ticketTypeResult.data.slug,
        }
      : null,
    event: eventResult.data ?? null,
    attendees: attendees.map((attendee) => {
      const ticket = ticketMap.get(attendee.id);
      return {
        ...attendee,
        seat_number: attendee.seat_id ? seatMap.get(attendee.seat_id) ?? null : null,
        ticket_code: ticket?.ticket_code ?? null,
        ticket_status: ticket?.status ?? null,
        qr_token: ticket?.qr_token ?? null,
      };
    }),
    installments: installmentsResult.data ?? [],
    payments: paymentsResult.data ?? [],
  };
}

export async function getOrderForUser(
  orderId: string,
  userId: string,
): Promise<OrderWithDetails | null> {
  const admin = requireAdminClient();
  const { data } = await admin
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle<OrderRecord>();
  if (!data) return null;
  return hydrateOrder(data);
}

export async function getOrderForAdmin(orderId: string): Promise<OrderWithDetails | null> {
  const admin = requireAdminClient();
  const { data } = await admin
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle<OrderRecord>();
  if (!data) return null;
  return hydrateOrder(data);
}

export async function getOrderByReference(reference: string): Promise<OrderWithDetails | null> {
  const admin = requireAdminClient();
  const { data } = await admin
    .from("orders")
    .select("*")
    .eq("reference", reference)
    .maybeSingle<OrderRecord>();
  if (!data) return null;
  return hydrateOrder(data);
}

export async function getOrdersForUser(userId: string): Promise<OrderWithDetails[]> {
  const admin = requireAdminClient();
  const { data } = await admin
    .from("orders")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(30)
    .returns<OrderRecord[]>();
  if (!data?.length) return [];
  return Promise.all(data.map((order) => hydrateOrder(order)));
}

export async function getPublicTicketByToken(token: string): Promise<TicketPass | null> {
  const admin = createAdminClient();
  if (!admin) return null;

  const { data: ticket } = await admin
    .from("tickets")
    .select("*")
    .eq("qr_token", token)
    .maybeSingle<TicketRecord>();
  if (!ticket) return null;

  const [attendeeResult, orderResult, eventResult, typeResult, seatResult] = await Promise.all([
    admin.from("attendees").select("*").eq("id", ticket.attendee_id).maybeSingle<AttendeeRecord>(),
    admin.from("orders").select("*").eq("id", ticket.order_id).maybeSingle<OrderRecord>(),
    admin.from("events").select("*").eq("id", ticket.event_id).maybeSingle<EventRecord>(),
    admin.from("ticket_types").select("*").eq("id", ticket.ticket_type_id).maybeSingle<TicketTypeRecord>(),
    admin.from("seats").select("id, code").eq("id", ticket.seat_id).maybeSingle<SeatRow>(),
  ]);

  if (!attendeeResult.data || !orderResult.data || !eventResult.data || !typeResult.data || !seatResult.data) {
    return null;
  }

  return {
    ticket,
    attendee: attendeeResult.data,
    order: orderResult.data,
    event: eventResult.data,
    ticketType: typeResult.data,
    seatNumber: seatResult.data.code,
  };
}

export interface TicketSummary {
  ticket: TicketRecord;
  attendee: AttendeeRecord;
  seatNumber: string;
  ticketTypeName: string;
  event: EventRecord | null;
}

export async function getTicketsForUser(userId: string): Promise<TicketSummary[]> {
  const admin = requireAdminClient();
  const { data: orders } = await admin.from("orders").select("id").eq("user_id", userId);
  if (!orders?.length) return [];

  const { data: tickets } = await admin
    .from("tickets")
    .select("*")
    .in("order_id", orders.map((order) => order.id))
    .order("created_at", { ascending: false })
    .returns<TicketRecord[]>();
  if (!tickets?.length) return [];

  const attendeeIds = tickets.map((ticket) => ticket.attendee_id);
  const seatIds = tickets.map((ticket) => ticket.seat_id);
  const typeIds = [...new Set(tickets.map((ticket) => ticket.ticket_type_id))];
  const eventIds = [...new Set(tickets.map((ticket) => ticket.event_id))];

  const [attendees, seats, types, events] = await Promise.all([
    admin.from("attendees").select("*").in("id", attendeeIds).returns<AttendeeRecord[]>(),
    admin.from("seats").select("id, code").in("id", seatIds).returns<SeatRow[]>(),
    admin.from("ticket_types").select("*").in("id", typeIds).returns<TicketTypeRecord[]>(),
    admin.from("events").select("*").in("id", eventIds).returns<EventRecord[]>(),
  ]);

  const attendeeMap = new Map((attendees.data ?? []).map((row) => [row.id, row]));
  const seatMap = new Map((seats.data ?? []).map((row) => [row.id, row.code]));
  const typeMap = new Map((types.data ?? []).map((row) => [row.id, row.name]));
  const eventMap = new Map((events.data ?? []).map((row) => [row.id, row]));

  return tickets.flatMap((ticket) => {
    const attendee = attendeeMap.get(ticket.attendee_id);
    if (!attendee) return [];
    return [
      {
        ticket,
        attendee,
        seatNumber: seatMap.get(ticket.seat_id) ?? "—",
        ticketTypeName: typeMap.get(ticket.ticket_type_id) ?? "Admission",
        event: eventMap.get(ticket.event_id) ?? null,
      },
    ];
  });
}

export interface BeginPaymentResult {
  authorizationUrl: string;
  reference: string;
}

/** Create (or reuse) a live Paystack checkout for the next amount due. */
export async function beginPaymentForOrder(
  orderId: string,
  userId: string,
): Promise<BeginPaymentResult> {
  const admin = requireAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle<OrderRecord>();
  if (!order) throw new AppError("Order not found.", { status: 404 });

  if (!["pending", "partially_paid"].includes(order.status)) {
    throw new AppError("This order is not open for payment.");
  }
  if (
    order.status === "pending" &&
    order.reservation_expires_at &&
    new Date(order.reservation_expires_at).getTime() < Date.now()
  ) {
    throw new AppError("Your seat hold has expired. Please start a new booking.");
  }

  let amountKobo = order.total_amount_kobo - order.amount_paid_kobo;
  let purpose: "full" | "initial" | "installment" | "balance" = order.payment_plan === "full" ? "full" : "initial";
  let installmentId: string | null = null;

  if (order.payment_plan === "installment") {
    const { data: installments } = await admin
      .from("installments")
      .select("*")
      .eq("order_id", order.id)
      .order("sequence")
      .returns<InstallmentRecord[]>();
    const next = nextInstallmentPayment(
      installments ?? [],
      order.total_amount_kobo,
      order.amount_paid_kobo,
    );
    if (!next) throw new AppError("This order has no outstanding balance.");
    amountKobo = next.amountKobo;
    purpose = next.purpose;
    installmentId = next.installment?.id ?? null;
  }

  if (amountKobo <= 0) throw new AppError("This order has no outstanding balance.");

  const { data: pending } = await admin
    .from("payments")
    .select("*")
    .eq("order_id", order.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<PaymentRecord>();

  if (pending) {
    const ageMinutes = (Date.now() - new Date(pending.created_at).getTime()) / 60_000;
    if (
      pending.authorization_url &&
      pending.amount_kobo === amountKobo &&
      pending.installment_id === installmentId &&
      ageMinutes < 25
    ) {
      return { authorizationUrl: pending.authorization_url, reference: pending.reference };
    }
    await admin
      .from("payments")
      .update({ status: "abandoned" })
      .eq("id", pending.id)
      .eq("status", "pending");
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("email, full_name")
    .eq("id", userId)
    .maybeSingle<{ email: string; full_name: string }>();
  if (!profile?.email) throw new AppError("Add an email address to your profile first.");

  const reference = generatePaymentReference();
  const initialized = await initializeTransaction({
    email: profile.email,
    amountKobo,
    reference,
    callbackUrl: `${env.appUrl}/checkout/callback`,
    channels: ["card", "bank_transfer", "ussd"],
    metadata: {
      order_id: order.id,
      order_reference: order.reference,
      purpose,
      installment_id: installmentId,
      attendee_name: profile.full_name,
      ticket_type_id: order.ticket_type_id,
    },
  });

  const { error } = await admin.from("payments").insert({
    order_id: order.id,
    user_id: userId,
    installment_id: installmentId,
    reference,
    provider: "paystack",
    amount_kobo: amountKobo,
    currency: "NGN",
    purpose,
    status: "pending",
    authorization_url: initialized.authorization_url,
    access_code: initialized.access_code,
  });

  if (error) {
    // Another tab may have won the one-pending-payment race.
    const { data: existing } = await admin
      .from("payments")
      .select("authorization_url, reference")
      .eq("order_id", order.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ authorization_url: string | null; reference: string }>();
    if (existing?.authorization_url) {
      return { authorizationUrl: existing.authorization_url, reference: existing.reference };
    }
    throw new AppError("We could not start the payment. Please try again.");
  }

  return { authorizationUrl: initialized.authorization_url, reference };
}

export interface ApplyPaymentOutcome {
  status: "applied" | "already_applied" | "refund_required" | "pending" | "failed";
  orderId?: string;
  orderReference?: string;
  orderStatus?: string;
  amountPaidKobo?: number;
  outstandingKobo?: number;
  ticketsIssued?: number;
}

/**
 * Server-side verification before any state changes. The amount is read from
 * our own payment row and checked against Paystack — never against the browser.
 */
export async function verifyAndApplyPayment(
  reference: string,
  expectedUserId?: string,
): Promise<ApplyPaymentOutcome> {
  const admin = requireAdminClient();
  const { data: payment } = await admin
    .from("payments")
    .select("*")
    .eq("reference", reference)
    .maybeSingle<PaymentRecord>();

  if (!payment) throw new AppError("Payment not found.", { status: 404 });
  if (expectedUserId && payment.user_id !== expectedUserId) {
    throw new AppError("This payment belongs to another account.", { status: 403 });
  }

  if (payment.status === "success") {
    const { data: order } = await admin.from("orders").select("*").eq("id", payment.order_id).maybeSingle<OrderRecord>();
    return {
      status: "already_applied",
      orderId: payment.order_id,
      orderReference: order?.reference,
      orderStatus: order?.status,
      amountPaidKobo: order?.amount_paid_kobo,
      outstandingKobo: order ? order.total_amount_kobo - order.amount_paid_kobo : undefined,
    };
  }

  if (payment.status === "refunded" || payment.status === "abandoned") {
    return { status: "failed", orderId: payment.order_id };
  }

  const transaction = await verifyTransaction(reference);
  if (transaction.status !== "success") {
    if (["failed", "reversed"].includes(transaction.status)) {
      await admin.from("payments").update({ status: "failed" }).eq("id", payment.id).eq("status", "pending");
      return { status: "failed", orderId: payment.order_id };
    }
    return { status: "pending", orderId: payment.order_id };
  }

  if (transaction.reference !== reference) {
    throw new AppError("Payment reference mismatch.");
  }
  if (Number(transaction.amount) !== payment.amount_kobo) {
    throw new AppError("The amount paid does not match the amount due. Please contact us.", {
      code: "AMOUNT_MISMATCH",
    });
  }
  if ((transaction.currency ?? "NGN") !== "NGN") {
    throw new AppError("Unexpected payment currency.");
  }

  const { data, error } = await admin.rpc("apply_payment", {
    p_reference: reference,
    p_provider_transaction_id: String(transaction.id),
    p_amount_kobo: Number(transaction.amount),
    p_channel: transaction.channel ?? null,
    p_currency: transaction.currency ?? "NGN",
    p_paid_at: transaction.paid_at ?? new Date().toISOString(),
    p_provider_payload: transaction,
  });

  if (error) {
    throw new AppError("We verified the payment but could not apply it. Please contact us.", {
      code: "APPLY_FAILED",
    });
  }

  const result = data as Record<string, unknown>;
  const status = (result.status as ApplyPaymentOutcome["status"]) ?? "applied";
  return {
    status,
    orderId: payment.order_id,
    orderReference: result.order_reference as string | undefined,
    orderStatus: result.order_status as string | undefined,
    amountPaidKobo: result.amount_paid_kobo as number | undefined,
    outstandingKobo: result.outstanding_kobo as number | undefined,
    ticketsIssued: result.tickets_issued as number | undefined,
  };
}
