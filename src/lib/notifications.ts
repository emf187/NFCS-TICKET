import "server-only";

import { defaultContent } from "@/lib/content";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeHtml, emailLayout, sendEmail, sendInstallmentReminderEmail, sendOrderCreatedEmail } from "@/lib/email";
import { formatMoney } from "@/lib/money";
import { formatDateTime, formatDueDate, formatEventDay } from "@/lib/dates";
import { locationLabel } from "@/lib/event-display";
import { hydrateOrder } from "@/lib/orders";
import { ticketQrPng } from "@/lib/qr";
import type {
  EventRecord,
  OrderWithDetails,
  PaymentRecord,
  ShopClaimRecord,
  ShopPassView,
} from "@/lib/types";

function eventEmailLine(event: EventRecord | null | undefined): string | undefined {
  if (!event) return undefined;
  return `${formatEventDay(event.event_date, event.timezone)} · ${locationLabel(event)}`;
}

async function alreadySent(template: string, recipient: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { data } = await admin
    .from("email_logs")
    .select("id")
    .eq("template", template)
    .eq("recipient", recipient)
    .eq("status", "sent")
    .limit(1)
    .maybeSingle();
  return Boolean(data);
}

export async function notifyOrderCreated(order: OrderWithDetails, firstPaymentKobo: number): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: profile } = await admin
    .from("profiles")
    .select("email, full_name")
    .eq("id", order.user_id)
    .maybeSingle<{ email: string; full_name: string }>();
  if (!profile?.email) return;
  if (await alreadySent("order-created", profile.email)) return;

  await sendOrderCreatedEmail({
    to: profile.email,
    name: profile.full_name || "there",
    userId: order.user_id,
    orderId: order.id,
    orderReference: order.reference,
    totalKobo: order.total_amount_kobo,
    plan: order.payment_plan,
    seatHoldMinutes: order.event?.reservation_minutes ?? 30,
    firstPaymentKobo,
    eventLine: eventEmailLine(order.event),
  });
}

function ticketRows(order: OrderWithDetails): string {
  return order.attendees
    .map((attendee) => {
      const passUrl = attendee.qr_token
        ? `${env.appUrl}/tickets/${attendee.qr_token}`
        : `${env.appUrl}/account/orders/${order.id}`;
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(attendee.full_name)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #241416;color:#cfc6c6;text-align:center;">${escapeHtml(attendee.seat_number ?? "—")}</td>
        <td style="padding:10px 0;border-bottom:1px solid #241416;color:#cfc6c6;text-align:right;"><a href="${passUrl}" style="color:#F5F1F1;">Open pass</a></td>
      </tr>`;
    })
    .join("");
}

/**
 * Send the buyer receipt, then a personal pass email to every attendee
 * address. Logs act as a guard so webhook + callback races do not duplicate.
 */
export async function sendPostPaymentEmails(reference: string): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;

  const { data: payment } = await admin
    .from("payments")
    .select("*")
    .eq("reference", reference)
    .maybeSingle<PaymentRecord>();
  if (!payment || payment.status !== "success") return;

  const { data: baseOrder } = await admin.from("orders").select("*").eq("id", payment.order_id).maybeSingle();
  if (!baseOrder) return;
  const order = await hydrateOrder(baseOrder);
  const fullyPaid = order.status === "paid";

  const { data: profile } = await admin
    .from("profiles")
    .select("email, full_name")
    .eq("id", order.user_id)
    .maybeSingle<{ email: string; full_name: string }>();

  if (profile?.email) {
    const template = `payment-receipt:${reference}`;
    if (!(await alreadySent(template, profile.email))) {
      const body = `
        <p style="margin:0 0 16px;">Hello ${escapeHtml(profile.full_name || "there")},</p>
        <p style="margin:0 0 16px;">We have received your payment for <strong>${escapeHtml(order.reference)}</strong>.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;width:100%;font-size:13px;color:#cfc6c6;">
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Paid now</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(payment.amount_kobo)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Total paid</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(order.amount_paid_kobo)} of ${formatMoney(order.total_amount_kobo)}</td></tr>
          <tr><td style="padding:8px 0;">Balance</td><td align="right" style="padding:8px 0;color:#F5F1F1;">${formatMoney(order.total_amount_kobo - order.amount_paid_kobo)}</td></tr>
        </table>
        ${
          fullyPaid
            ? "<p style=\"margin:0 0 16px;\">Your order is fully paid. Your seats are confirmed and your admission passes have been issued.</p>"
            : "<p style=\"margin:0 0 16px;\">This is a provisional receipt. Your seats stay held while your plan is current. Admission passes are issued only when the order is fully paid.</p>"
        }
        <p style="margin:0;">Thank you for being part of the tenth edition.</p>`;
      await sendEmail({
        to: profile.email,
        subject: fullyPaid
          ? `Payment received — ${order.reference} confirmed`
          : `Provisional receipt — ${order.reference}`,
        html: emailLayout({
          preheader: fullyPaid ? "Your ART FIESTA AT 10 seats are confirmed." : "Your payment has been recorded.",
          heading: fullyPaid ? "The seats are yours." : "Payment recorded.",
          body,
          ctaLabel: fullyPaid ? "View my tickets" : "View my plan",
          ctaUrl: `${env.appUrl}/account/orders/${order.id}`,
          footnote: fullyPaid
            ? "Bring the QR pass on your phone, or the PDF, to the door. Each pass admits one person once."
            : "A partial payment does not admit you. Clear the balance to unlock your passes.",
          eventLine: eventEmailLine(order.event),
        }),
        template,
        userId: order.user_id,
        orderId: order.id,
      });
    }
  }

  if (fullyPaid) {
    const groups = new Map<string, typeof order.attendees>();
    for (const attendee of order.attendees) {
      const email = attendee.email.trim().toLowerCase();
      if (!email) continue;
      groups.set(email, [...(groups.get(email) ?? []), attendee]);
    }

    for (const [email, attendees] of groups) {
      if (await alreadySent("tickets-issued", email)) continue;
      const rows = attendees
        .map((attendee) => {
          const passUrl = attendee.qr_token
            ? `${env.appUrl}/tickets/${attendee.qr_token}`
            : `${env.appUrl}/account/orders/${order.id}`;
          return `<tr>
            <td style="padding:10px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(attendee.full_name)}<br /><span style="font-size:11px;color:#888888;">${escapeHtml(order.ticket_type?.name ?? "Admission")}</span></td>
            <td style="padding:10px 0;border-bottom:1px solid #241416;color:#cfc6c6;text-align:center;">${escapeHtml(attendee.seat_number ?? "—")}</td>
            <td style="padding:10px 0;border-bottom:1px solid #241416;text-align:right;"><a href="${passUrl}" style="color:#B00020;">Open pass →</a></td>
          </tr>`;
        })
        .join("");

      await sendEmail({
        to: email,
        subject: `Your admission pass — ART FIESTA AT 10`,
        html: emailLayout({
          preheader: "Your personal pass for ART FIESTA AT 10 is ready.",
          heading: "Your pass is ready.",
          body: `
            <p style="margin:0 0 16px;">${escapeHtml(order.event?.name ?? "ART FIESTA AT 10")} · ${formatDateTime(order.event?.event_date ?? null)}${order.event ? ` · ${escapeHtml(locationLabel(order.event))}` : ""}.</p>
            <p style="margin:0 0 14px;">This pass is personal and admits one person once. Have it ready at the door.</p>
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;width:100%;font-size:13px;color:#cfc6c6;">
              <tr><th align="left" style="padding:6px 0;font-size:10px;letter-spacing:2px;color:#888888;text-transform:uppercase;">Name</th><th align="center" style="padding:6px 0;font-size:10px;letter-spacing:2px;color:#888888;text-transform:uppercase;">Seat</th><th align="right" style="padding:6px 0;font-size:10px;letter-spacing:2px;color:#888888;text-transform:uppercase;">Pass</th></tr>
              ${rows}
            </table>
            <p style="margin:0 0 16px;">Order ${escapeHtml(order.reference)} is fully paid. Open your pass for the QR code and the printable PDF.</p>
            <p style="margin:0;">Doors open before the performance. Late admission is at the venue's discretion.</p>`,
          ctaLabel: "My tickets",
          ctaUrl: `${env.appUrl}/account/tickets`,
          footnote: "If you cannot attend, contact us before reselling a pass. Passes are non-transferable without written consent.",
          eventLine: eventEmailLine(order.event),
        }),
        template: "tickets-issued",
        userId: order.user_id,
        orderId: order.id,
      });
    }
  }

  if (env.adminEmail) {
    const template = `admin-payment:${reference}`;
    if (!(await alreadySent(template, env.adminEmail))) {
      await sendEmail({
        to: env.adminEmail,
        subject: `${fullyPaid ? "PAID" : "PART PAYMENT"} · ${order.reference} · ${formatMoney(payment.amount_kobo)}`,
        html: emailLayout({
          preheader: "A ticket payment has been recorded.",
          heading: fullyPaid ? "Order fully paid." : "Partial payment received.",
          body: `<p style="margin:0 0 12px;">${escapeHtml(profile?.full_name ?? "Attendee")} · ${escapeHtml(profile?.email ?? "")}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13px;color:#cfc6c6;">
              <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Order</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${order.reference}</td></tr>
              <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Amount</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(payment.amount_kobo)}</td></tr>
              <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Seats</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${order.attendees.map((a) => escapeHtml(a.seat_number ?? "—")).join(", ")}</td></tr>
              <tr><td style="padding:8px 0;">Balance</td><td align="right" style="padding:8px 0;color:#F5F1F1;">${formatMoney(order.total_amount_kobo - order.amount_paid_kobo)}</td></tr>
            </table>`,
          ctaLabel: "Open admin order",
          ctaUrl: `${env.appUrl}/admin/orders/${order.id}`,
          footnote: "Operational notification from the ticketing system.",
          eventLine: eventEmailLine(order.event),
        }),
        template,
        userId: null,
        orderId: order.id,
      });
    }
  }
}

/**
 * Send a payment-window customer their QR admission pass, with the QR PNG
 * attached so it can be shown offline at the door as well as opened online.
 */
export async function sendShopPassEmail(view: ShopPassView): Promise<boolean> {
  const { pass, claim, event } = view;
  const passUrl = `${env.appUrl}/pass/${pass.qr_token}`;
  const pdfUrl = `${env.appUrl}/api/passes/${pass.qr_token}/pdf`;
  const amountLine =
    claim.amount_kobo && claim.amount_kobo > 0 ? formatMoney(claim.amount_kobo) : "Confirmed";
  let attachments: { filename: string; content: Buffer }[] | undefined;
  try {
    attachments = [
      { filename: `AF10-${pass.ticket_code}.png`, content: await ticketQrPng(pass.ticket_code) },
    ];
  } catch {
    attachments = undefined;
  }

  const result = await sendEmail({
    to: pass.email,
    subject: `Your QR pass — ${claim.window_label} · ART FIESTA AT 10`,
    html: emailLayout({
      preheader: `Your QR pass for ${event.name} is ready.`,
      heading: "Your QR pass is ready.",
      body: `
        <p style="margin:0 0 16px;">Hello ${escapeHtml(pass.attendee_name)},</p>
        <p style="margin:0 0 16px;">Your Paystack payment for <strong>${escapeHtml(claim.window_label)}</strong> is confirmed. Your personal QR admission pass is ready — the QR image is attached to this email and also opens from the link below.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;width:100%;font-size:13px;color:#cfc6c6;">
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Pass</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(claim.window_label)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Paid</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(amountLine)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Paystack reference</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;font-family:monospace;">${escapeHtml(claim.reference)}</td></tr>
          <tr><td style="padding:8px 0;">Pass code</td><td align="right" style="padding:8px 0;color:#F5F1F1;font-family:monospace;">${escapeHtml(pass.ticket_code)}</td></tr>
        </table>
        <p style="margin:0 0 16px;">${escapeHtml(event.name)} · ${formatDateTime(event.event_date)} · ${escapeHtml(locationLabel(event))}.</p>
        <p style="margin:0 0 16px;">One person, one scan. Open the pass online or show the attached QR image at the door. You can also download the printable PDF from your pass page.</p>
        <p style="margin:0;">Keep this pass private — anyone with the link or QR can use it once.</p>`,
      ctaLabel: "Open my QR pass",
      ctaUrl: passUrl,
      footnote: `Printable PDF: <a href="${pdfUrl}" style="color:#cfc6c6;">${pdfUrl}</a>`,
      eventLine: eventEmailLine(event),
    }),
    template: "shop-pass-issued",
    userId: null,
    orderId: null,
    attachments,
  });
  return result.sent;
}

/** Alert the organiser that a payment-window claim needs a manual look. */
export async function sendShopClaimPendingEmail(claim: ShopClaimRecord): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const to = env.adminEmail || defaultContent.contact.email;
  await sendEmail({
    to,
    subject: `Payment claim awaiting confirmation — ${claim.reference}`,
    html: emailLayout({
      preheader: "A payment-window customer is waiting for a QR pass.",
      heading: "A payment claim needs confirmation.",
      body: `
        <p style="margin:0 0 12px;">A customer submitted a Paystack payment reference for a QR pass. Paystack did not confirm it automatically, so it is waiting in the admin payment claims queue.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13px;color:#cfc6c6;">
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Name</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(claim.full_name)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Email</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(claim.email)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Phone</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(claim.phone)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Payment window</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(claim.window_label)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Paystack reference</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;font-family:monospace;">${escapeHtml(claim.reference)}</td></tr>
          <tr><td style="padding:8px 0;">Claimed</td><td align="right" style="padding:8px 0;color:#F5F1F1;">${formatDateTime(claim.created_at)}</td></tr>
        </table>
        <p style="margin:16px 0 0;">Check the payment in your Paystack dashboard, then verify or approve it from the claims queue to generate the QR pass.</p>`,
      ctaLabel: "Open payment claims",
      ctaUrl: `${env.appUrl}/admin/claims`,
      footnote: "Operational notification from the ticketing system.",
    }),
    template: "shop-claim-pending",
    userId: null,
    orderId: null,
  });
}

/** Daily cron reminders. At most one reminder per order every 20 hours. */
export async function sendInstallmentReminderBatch(): Promise<{ sent: number; checked: number }> {
  const admin = createAdminClient();
  if (!admin) return { sent: 0, checked: 0 };

  const horizon = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const { data: installments } = await admin
    .from("installments")
    .select("*")
    .in("status", ["pending", "overdue"])
    .lte("due_date", horizon)
    .order("due_date")
    .limit(250);

  if (!installments?.length) return { sent: 0, checked: 0 };

  const byOrder = new Map<string, typeof installments>();
  for (const installment of installments) {
    byOrder.set(installment.order_id, [...(byOrder.get(installment.order_id) ?? []), installment]);
  }

  let sent = 0;
  let checked = 0;

  for (const [orderId, rows] of byOrder) {
    checked += 1;
    const { data: order } = await admin
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .in("status", ["pending", "partially_paid"])
      .maybeSingle();
    if (!order) continue;

    const { data: recent } = await admin
      .from("email_logs")
      .select("id")
      .eq("order_id", orderId)
      .eq("template", "installment-reminder")
      .eq("status", "sent")
      .gte("created_at", new Date(Date.now() - 20 * 3_600_000).toISOString())
      .limit(1)
      .maybeSingle();
    if (recent) continue;

    const { data: profile } = await admin
      .from("profiles")
      .select("email, full_name")
      .eq("id", order.user_id)
      .maybeSingle<{ email: string; full_name: string }>();
    if (!profile?.email) continue;

    const row = rows.find((item) => item.amount_paid_kobo < item.amount_due_kobo);
    if (!row) continue;

    await sendInstallmentReminderEmail({
      to: profile.email,
      name: profile.full_name || "there",
      userId: order.user_id,
      orderId: order.id,
      orderReference: order.reference,
      amountKobo: row.amount_due_kobo - row.amount_paid_kobo,
      dueDate: row.due_date,
      overdue: row.status === "overdue" || new Date(row.due_date) < new Date(),
    });
    sent += 1;
  }

  return { sent, checked };
}

export async function resendOrderTickets(orderId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { data: order } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order || order.status !== "paid") return false;
  const detailed = await hydrateOrder(order);
  const groups = new Map<string, typeof detailed.attendees>();
  for (const attendee of detailed.attendees) {
    const email = attendee.email.trim().toLowerCase();
    if (!email) continue;
    groups.set(email, [...(groups.get(email) ?? []), attendee]);
  }

  for (const [email, attendees] of groups) {
    const rows = attendees
      .map((attendee) => {
        const passUrl = attendee.qr_token ? `${env.appUrl}/tickets/${attendee.qr_token}` : `${env.appUrl}/account`;
        return `<tr>
          <td style="padding:10px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(attendee.full_name)}</td>
          <td style="padding:10px 0;border-bottom:1px solid #241416;color:#cfc6c6;text-align:center;">${escapeHtml(attendee.seat_number ?? "—")}</td>
          <td style="padding:10px 0;border-bottom:1px solid #241416;text-align:right;"><a href="${passUrl}" style="color:#B00020;">Open pass →</a></td>
        </tr>`;
      })
      .join("");

    await sendEmail({
      to: email,
      subject: "Your admission pass (resent) — ART FIESTA AT 10",
      html: emailLayout({
        preheader: "Your personal pass, resent.",
        heading: "Your pass, again.",
        body: `<p style="margin:0 0 16px;">A resent copy of the admission pass for ${formatDateTime(detailed.event?.event_date ?? null)}.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;width:100%;font-size:13px;color:#cfc6c6;">${rows}</table>
          <p style="margin:0;">Order ${escapeHtml(detailed.reference)} · seats ${escapeHtml(detailed.attendees.map((a) => a.seat_number ?? "—").join(", "))}.</p>`,
        ctaLabel: "My tickets",
        ctaUrl: `${env.appUrl}/account/tickets`,
        footnote: "If you did not request this, contact the organiser immediately.",
        eventLine: eventEmailLine(detailed.event),
      }),
      template: "tickets-resent",
      userId: detailed.user_id,
      orderId: detailed.id,
    });
  }

  return groups.size > 0;
}
