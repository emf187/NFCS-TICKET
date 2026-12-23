import "server-only";

import { defaultContent, mergeContent } from "@/lib/content";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  escapeHtml,
  emailLayout,
  sendEmail,
  sendInstallmentReminderEmail,
  sendOrderCreatedEmail,
  type EmailAttachment,
} from "@/lib/email";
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

/**
 * The event schedule, included in official ticket emails so every buyer has the
 * running order in their inbox as well as on the website.
 */
function scheduleEmailHtml(event: EventRecord | null | undefined): string {
  const schedule = mergeContent(event?.content).schedule;
  if (!schedule.items.length) return "";
  const rows = schedule.items
    .map((item, index) => {
      const detail = [item.tag, item.time].filter(Boolean).map(escapeHtml).join(" · ");
      return `<tr>
        <td style="padding:9px 0;border-bottom:1px solid #241416;width:32px;vertical-align:top;font-family:monospace;font-size:11px;color:#B00020;">${String(index + 1).padStart(2, "0")}</td>
        <td style="padding:9px 0;border-bottom:1px solid #241416;vertical-align:top;color:#F5F1F1;font-size:13px;">${escapeHtml(item.title)}${detail ? `<br /><span style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#888888;">${detail}</span>` : ""}</td>
      </tr>`;
    })
    .join("");
  return `<div style="margin:26px 0 22px;border-top:1px solid #2a1417;padding-top:22px;">
    <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#B00020;font-weight:bold;">Event schedule</p>
    <p style="margin:0 0 12px;font-size:12px;line-height:1.6;color:#888888;">${escapeHtml(schedule.intro)}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${rows}</table>
    ${schedule.note ? `<p style="margin:12px 0 0;font-size:11px;line-height:1.7;color:#888888;">${escapeHtml(schedule.note)}</p>` : ""}
    <p style="margin:10px 0 0;font-size:11px;line-height:1.7;"><a href="${env.appUrl}/#schedule" style="color:#b0a6a6;text-decoration:underline;">View the event schedule on the website</a></p>
  </div>`;
}

function eventEmailLine(event: EventRecord | null | undefined): string | undefined {
  if (!event) return undefined;
  return `${formatEventDay(event.event_date, event.timezone)} · ${locationLabel(event)}`;
}

async function alreadySent(
  template: string,
  recipient: string,
  orderId?: string | null,
): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  let query = admin
    .from("email_logs")
    .select("id")
    .eq("template", template)
    .eq("recipient", recipient)
    .eq("status", "sent");
  if (orderId) query = query.eq("order_id", orderId);
  const { data } = await query.limit(1).maybeSingle();
  return Boolean(data);
}

/**
 * Build PNG QR attachments for a group of attendees. The attachments are also
 * referenced inline from the email HTML via `cid:` so the QR code is visible in
 * the message body, with the PNG still available for offline use at the door.
 */
async function buildTicketQrAttachments(
  attendees: OrderWithDetails["attendees"],
): Promise<{ attachments: EmailAttachment[]; contentIds: Map<string, string> }> {
  const attachments: EmailAttachment[] = [];
  const contentIds = new Map<string, string>();
  for (const attendee of attendees) {
    if (!attendee.ticket_code || contentIds.has(attendee.ticket_code)) continue;
    try {
      const contentId = `ticket-${attendee.ticket_code}`;
      attachments.push({
        filename: `${attendee.ticket_code}.png`,
        content: await ticketQrPng(attendee.ticket_code),
        contentType: "image/png",
        contentId,
      });
      contentIds.set(attendee.ticket_code, contentId);
    } catch {
      // The pass link still contains the QR code.
    }
  }
  return { attachments, contentIds };
}

function ticketBlockHtml(
  attendee: OrderWithDetails["attendees"][number],
  options: {
    order: OrderWithDetails;
    contentId?: string;
    passUrl: string;
    pdfUrl?: string;
  },
): string {
  const code = attendee.ticket_code ?? "Pass pending";
  const category = options.order.ticket_type?.name ?? "Admission";
  const links = [
    `<a href="${options.passUrl}" style="color:#B00020;font-weight:bold;text-decoration:none;">Open pass</a>`,
    options.pdfUrl
      ? `<a href="${options.pdfUrl}" style="color:#B00020;font-weight:bold;text-decoration:none;">PDF</a>`
      : null,
  ]
    .filter(Boolean)
    .join(' <span style="color:#555555;">·</span> ');
  const qrCell = options.contentId
    ? `<img src="cid:${options.contentId}" width="112" height="112" alt="QR code for ${escapeHtml(code)}" style="display:block;width:112px;height:112px;background:#ffffff;padding:6px;border:1px solid #241416;" />`
    : `<div style="width:124px;height:124px;border:1px dashed #241416;color:#888888;font-size:10px;line-height:124px;text-align:center;text-transform:uppercase;letter-spacing:1px;">QR on pass</div>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 14px;border:1px solid #241416;background:#0d0d0d;">
    <tr>
      <td width="142" style="width:142px;padding:12px 0 12px 12px;vertical-align:top;">${qrCell}</td>
      <td style="padding:12px 14px;vertical-align:top;font-size:13px;line-height:1.65;color:#cfc6c6;">
        <div style="font-size:16px;font-weight:bold;color:#F5F1F1;">${escapeHtml(attendee.full_name)}</div>
        <div style="margin-top:2px;font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#888888;">${escapeHtml(category)} · ${escapeHtml(code)}</div>
        <div style="margin-top:8px;">Seat <strong style="color:#F5F1F1;">${escapeHtml(attendee.seat_number ?? "—")}</strong></div>
        <div style="margin-top:8px;">${links}</div>
      </td>
    </tr>
  </table>`;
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
  if (await alreadySent("order-created", profile.email, order.id)) return;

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
  const upcoming = order.installments
    .filter(
      (item) =>
        !["paid", "cancelled", "waived"].includes(item.status) &&
        item.amount_paid_kobo < item.amount_due_kobo,
    )
    .sort((a, b) => a.sequence - b.sequence)[0];
  const outstandingKobo = Math.max(0, order.total_amount_kobo - order.amount_paid_kobo);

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
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Category</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(order.ticket_type?.name ?? "Admission")}${order.quantity > 1 ? ` × ${order.quantity}` : ""}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Paid now</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(payment.amount_kobo)}</td></tr>
          <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Total paid</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(order.amount_paid_kobo)} of ${formatMoney(order.total_amount_kobo)}</td></tr>
          <tr><td style="padding:8px 0;${upcoming ? "border-bottom:1px solid #241416;" : ""}">Remaining balance</td><td align="right" style="padding:8px 0;${upcoming ? "border-bottom:1px solid #241416;" : ""}color:#F5F1F1;">${formatMoney(outstandingKobo)}</td></tr>
          ${
            upcoming
              ? `<tr><td style="padding:8px 0;">Next installment</td><td align="right" style="padding:8px 0;color:#F5F1F1;">${formatMoney(upcoming.amount_due_kobo - upcoming.amount_paid_kobo)} · due ${formatDueDate(upcoming.due_date)}</td></tr>`
              : ""
          }
        </table>
        ${
          fullyPaid
            ? "<p style=\"margin:0 0 16px;\">Your order is fully paid. Your seats are confirmed and your official QR admission passes have been issued.</p>"
            : `<p style="margin:0 0 16px;">This is a provisional receipt — it is not an admission ticket. Your seat remains reserved while your installment plan is current. Next payment: <strong>${upcoming ? `${formatMoney(upcoming.amount_due_kobo - upcoming.amount_paid_kobo)} due ${formatDueDate(upcoming.due_date)}` : formatMoney(outstandingKobo)}</strong>. Admission passes are issued only when the order is fully paid.</p>`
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
      if (await alreadySent("tickets-issued", email, order.id)) continue;
      const { attachments: ticketAttachments, contentIds } = await buildTicketQrAttachments(attendees);
      const blocks = attendees
        .map((attendee) => {
          const passUrl = attendee.qr_token
            ? `${env.appUrl}/tickets/${attendee.qr_token}`
            : `${env.appUrl}/account/orders/${order.id}`;
          const pdfUrl = attendee.qr_token
            ? `${env.appUrl}/api/tickets/${attendee.qr_token}/pdf`
            : undefined;
          return ticketBlockHtml(attendee, {
            order,
            contentId: attendee.ticket_code ? contentIds.get(attendee.ticket_code) : undefined,
            passUrl,
            pdfUrl,
          });
        })
        .join("");

      await sendEmail({
        to: email,
        subject: `Your official ticket — ART FIESTA AT 10`,
        html: emailLayout({
          preheader: "Your personal QR ticket for ART FIESTA AT 10 is ready.",
          heading: "Your ticket is ready.",
          body: `
            <p style="margin:0 0 16px;">Hello ${escapeHtml(attendees[0]?.full_name ?? "there")},</p>
            <p style="margin:0 0 16px;">${escapeHtml(order.event?.name ?? "ART FIESTA AT 10")} · ${formatDateTime(order.event?.event_date ?? null)}${order.event ? ` · ${escapeHtml(locationLabel(order.event))}` : ""}.</p>
            <p style="margin:0 0 14px;">Your payment is confirmed and your official ticket${attendees.length > 1 ? "s are" : " is"} below. ${attendees.length > 1 ? "Each QR code is" : "The QR code is"} shown here and attached to this email. Each pass is personal and admits one person once.</p>
            ${blocks}
            <p style="margin:0 0 16px;">Order ${escapeHtml(order.reference)} is fully paid. Open your pass to show the QR code on screen or download the printable PDF, or show the attached QR image at the door.</p>
            ${scheduleEmailHtml(order.event)}
            <p style="margin:0;">Doors open before the performance. Late admission is at the venue's discretion.</p>`,
          ctaLabel: "My tickets",
          ctaUrl: `${env.appUrl}/account/tickets`,
          footnote: "If you cannot attend, contact us before reselling a pass. Passes are non-transferable without written consent.",
          eventLine: eventEmailLine(order.event),
        }),
        template: "tickets-issued",
        userId: order.user_id,
        orderId: order.id,
        attachments: ticketAttachments.length ? ticketAttachments : undefined,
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
  let attachments: EmailAttachment[] | undefined;
  try {
    attachments = [
      {
        filename: `AF10-${pass.ticket_code}.png`,
        content: await ticketQrPng(pass.ticket_code),
        contentType: "image/png",
      },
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

/** Email the buyer when an order is cancelled or a refund is recorded/initiated. */
export async function sendOrderClosedEmail(
  orderId: string,
  kind: "refund" | "cancel",
  detail?: { amountKobo?: number; reference?: string | null; note?: string | null },
): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: baseOrder } = await admin
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  if (!baseOrder) return;
  const order = await hydrateOrder(baseOrder);
  const { data: profile } = await admin
    .from("profiles")
    .select("email, full_name")
    .eq("id", order.user_id)
    .maybeSingle<{ email: string; full_name: string }>();
  if (!profile?.email) return;

  const amount =
    detail?.amountKobo ??
    (kind === "refund" ? order.amount_refunded_kobo : order.refund_due_kobo) ??
    0;
  const reference = detail?.reference ?? order.refund_reference ?? "";
  const note = detail?.note ?? order.cancel_reason ?? "";
  const isRefund = kind === "refund";
  const body = `
    <p style="margin:0 0 16px;">Hello ${escapeHtml(profile.full_name || "there")},</p>
    <p style="margin:0 0 16px;">${
      isRefund
        ? `A refund has been recorded on order <strong>${escapeHtml(order.reference)}</strong>.`
        : `Order <strong>${escapeHtml(order.reference)}</strong> has been cancelled.`
    }</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;width:100%;font-size:13px;color:#cfc6c6;">
      <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Category</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${escapeHtml(order.ticket_type?.name ?? "Admission")}</td></tr>
      <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Amount</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(Math.max(0, amount))}</td></tr>
      ${reference ? `<tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Reference</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;font-family:monospace;">${escapeHtml(reference)}</td></tr>` : ""}
      ${note ? `<tr><td style="padding:8px 0;">Note</td><td align="right" style="padding:8px 0;color:#F5F1F1;">${escapeHtml(note)}</td></tr>` : ""}
    </table>
    <p style="margin:0 0 16px;">${
      isRefund
        ? "Paystack and your bank control how long the refund takes to appear on your statement. Any un-scanned pass for a fully refunded order is now void."
        : "Any admission pass on this order is now void. Money already paid is never confiscated — the organiser will contact you about any refund due."
    }</p>
    <p style="margin:0;">If you have questions, reply to this email or use the contact address on the website.</p>`;

  await sendEmail({
    to: profile.email,
    subject: isRefund ? `Refund update — ${order.reference}` : `Order cancelled — ${order.reference}`,
    html: emailLayout({
      preheader: isRefund ? "A refund has been recorded on your order." : "Your order has been cancelled.",
      heading: isRefund ? "Refund recorded." : "Order cancelled.",
      body,
      ctaLabel: "View my account",
      ctaUrl: `${env.appUrl}/account/orders/${order.id}`,
      footnote: "This is an automated message about your ART FIESTA AT 10 order.",
      eventLine: eventEmailLine(order.event),
    }),
    template: isRefund ? "refund-recorded" : "order-cancelled",
    userId: order.user_id,
    orderId: order.id,
  });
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
    const { attachments: ticketAttachments, contentIds } = await buildTicketQrAttachments(attendees);
    const blocks = attendees
      .map((attendee) => {
        const passUrl = attendee.qr_token
          ? `${env.appUrl}/tickets/${attendee.qr_token}`
          : `${env.appUrl}/account`;
        const pdfUrl = attendee.qr_token
          ? `${env.appUrl}/api/tickets/${attendee.qr_token}/pdf`
          : undefined;
        return ticketBlockHtml(attendee, {
          order: detailed,
          contentId: attendee.ticket_code ? contentIds.get(attendee.ticket_code) : undefined,
          passUrl,
          pdfUrl,
        });
      })
      .join("");

    await sendEmail({
      to: email,
      subject: "Your admission pass (resent) — ART FIESTA AT 10",
      html: emailLayout({
        preheader: "Your personal QR pass, resent.",
        heading: "Your pass, again.",
        body: `<p style="margin:0 0 16px;">A resent copy of the admission pass for ${formatDateTime(detailed.event?.event_date ?? null)}. The QR code${attendees.length > 1 ? "s are" : " is"} shown below and attached to this email.</p>
          ${blocks}
          <p style="margin:0;">Order ${escapeHtml(detailed.reference)} · seats ${escapeHtml(detailed.attendees.map((a) => a.seat_number ?? "—").join(", "))}.</p>
          ${scheduleEmailHtml(detailed.event)}`,
        ctaLabel: "My tickets",
        ctaUrl: `${env.appUrl}/account/tickets`,
        footnote: "If you did not request this, contact the organiser immediately.",
        eventLine: eventEmailLine(detailed.event),
      }),
      template: "tickets-resent",
      userId: detailed.user_id,
      orderId: detailed.id,
      attachments: ticketAttachments.length ? ticketAttachments : undefined,
    });
  }

  return groups.size > 0;
}
