import { NextResponse, type NextRequest } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  AttendeeRecord,
  OrderRecord,
  PaymentRecord,
  ProfileRecord,
  TicketRecord,
  TicketTypeRecord,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS_FILTERS: Record<string, string[] | null> = {
  all: null,
  paid: ["paid"],
  partially_paid: ["partially_paid"],
  pending: ["pending"],
  closed: ["cancelled", "expired"],
  refunded: ["refunded"],
};

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csvRow(cells: unknown[]): string {
  return cells.map(csvCell).join(",");
}

function naira(kobo: number | null | undefined): string {
  if (!Number.isFinite(Number(kobo))) return "0.00";
  return (Number(kobo) / 100).toFixed(2);
}

function fileDate(): string {
  return new Date().toISOString().slice(0, 10);
}

async function inChunks<T>(
  ids: string[],
  run: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let index = 0; index < ids.length; index += 150) {
    const { data } = await run(ids.slice(index, index + 150));
    if (data) rows.push(...data);
  }
  return rows;
}

/**
 * Full operational ledger. Administrator-only, always read with the service
 * role, and streamed as a CSV download so it never lands in a public cache.
 */
export async function GET(request: NextRequest) {
  const session = await getAuthSession().catch(() => null);
  if (!session || session.profile.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Ticketing is not configured." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const statusKey = searchParams.get("status") ?? "all";
  const statuses = STATUS_FILTERS[statusKey] ?? null;
  const q = (searchParams.get("q") ?? "").trim().slice(0, 80);

  let query = admin
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(2000);
  if (statuses) query = query.in("status", statuses);
  if (q) query = query.ilike("reference", `%${q.replace(/[%_,]/g, "")}%`);

  const { data: orderRows, error } = await query.returns<OrderRecord[]>();
  if (error) {
    return NextResponse.json({ error: "Could not read the orders ledger." }, { status: 500 });
  }
  const orders = orderRows ?? [];

  const orderIds = orders.map((order) => order.id);
  const userIds = [...new Set(orders.map((order) => order.user_id))];
  const typeIds = [...new Set(orders.map((order) => order.ticket_type_id))];

  const [profiles, types, attendees, tickets, payments] = await Promise.all([
    inChunks<Pick<ProfileRecord, "id" | "full_name" | "email" | "attendee_id" | "phone">>(
      userIds,
      (chunk) =>
        admin
          .from("profiles")
          .select("id, full_name, email, attendee_id, phone")
          .in("id", chunk),
    ),
    inChunks<TicketTypeRecord>(typeIds, (chunk) =>
      admin.from("ticket_types").select("*").in("id", chunk),
    ),
    inChunks<AttendeeRecord>(orderIds, (chunk) =>
      admin.from("attendees").select("*").in("order_id", chunk).order("created_at"),
    ),
    inChunks<TicketRecord>(orderIds, (chunk) =>
      admin.from("tickets").select("*").in("order_id", chunk),
    ),
    inChunks<PaymentRecord>(orderIds, (chunk) =>
      admin
        .from("payments")
        .select("*")
        .in("order_id", chunk)
        .order("created_at", { ascending: false }),
    ),
  ]);

  const seatIds = [...new Set(attendees.map((attendee) => attendee.seat_id).filter(Boolean))] as string[];
  const seats = await inChunks<{ id: string; code: string }>(seatIds, (chunk) =>
    admin.from("seats").select("id, code").in("id", chunk),
  );

  const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
  const typeMap = new Map(types.map((type) => [type.id, type]));
  const seatMap = new Map(seats.map((seat) => [seat.id, seat.code]));
  const ticketMap = new Map(tickets.map((ticket) => [ticket.attendee_id, ticket]));
  const attendeeMap = new Map<string, AttendeeRecord[]>();
  for (const attendee of attendees) {
    attendeeMap.set(attendee.order_id, [...(attendeeMap.get(attendee.order_id) ?? []), attendee]);
  }
  const paymentMap = new Map<string, PaymentRecord[]>();
  for (const payment of payments) {
    paymentMap.set(payment.order_id, [...(paymentMap.get(payment.order_id) ?? []), payment]);
  }

  const header = [
    "order_reference",
    "created_at",
    "order_status",
    "payment_plan",
    "buyer_name",
    "buyer_email",
    "buyer_phone",
    "attendee_id",
    "category",
    "quantity",
    "total_ngn",
    "paid_ngn",
    "outstanding_ngn",
    "refunded_ngn",
    "refund_due_ngn",
    "attendee_name",
    "attendee_email",
    "attendee_phone",
    "seat",
    "ticket_code",
    "ticket_status",
    "checked_in_at",
    "payment_references",
  ];

  const lines: string[] = [csvRow(header)];

  for (const order of orders) {
    const profile = profileMap.get(order.user_id);
    const type = typeMap.get(order.ticket_type_id);
    const orderAttendees = attendeeMap.get(order.id) ?? [];
    const orderPayments = paymentMap.get(order.id) ?? [];
    const paymentRefs = orderPayments
      .map((payment) => `${payment.reference}${payment.status === "success" ? "" : ` (${payment.status})`}`)
      .join(" | ");

    const base = [
      order.reference,
      order.created_at,
      order.status,
      order.payment_plan,
      profile?.full_name ?? "",
      profile?.email ?? "",
      profile?.phone ?? "",
    ];

    const financial = [
      type?.name ?? "",
      order.quantity,
      naira(order.total_amount_kobo),
      naira(order.amount_paid_kobo),
      naira(Math.max(0, order.total_amount_kobo - order.amount_paid_kobo)),
      naira(order.amount_refunded_kobo),
      naira(order.refund_due_kobo),
    ];

    if (orderAttendees.length === 0) {
      lines.push(csvRow([...base, profile?.attendee_id ?? "", ...financial, "", "", "", "", "", "", "", paymentRefs]));
      continue;
    }

    for (const attendee of orderAttendees) {
      const ticket = ticketMap.get(attendee.id);
      lines.push(
        csvRow([
          ...base,
          profile?.attendee_id ?? "",
          ...financial,
          attendee.full_name,
          attendee.email,
          attendee.phone,
          attendee.seat_id ? seatMap.get(attendee.seat_id) ?? "" : "",
          ticket?.ticket_code ?? "",
          ticket?.status ?? "not_issued",
          ticket?.checked_in_at ?? "",
          paymentRefs,
        ]),
      );
    }
  }

  const body = `\uFEFF${lines.join("\r\n")}\r\n`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="art-fiesta-orders-${fileDate()}.csv"`,
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
