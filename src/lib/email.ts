import "server-only";

import { Resend } from "resend";
import { env, isEmailConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

const resend = isEmailConfigured ? new Resend(env.resendKey) : null;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
  contentId?: string;
}

interface EmailInput {
  to: string;
  subject: string;
  html: string;
  template: string;
  userId?: string | null;
  orderId?: string | null;
  attachments?: EmailAttachment[];
}

export async function sendEmail(input: EmailInput): Promise<{ sent: boolean; id?: string }> {
  const admin = createAdminClient();

  if (!resend) {
    await admin?.from("email_logs").insert({
      user_id: input.userId ?? null,
      order_id: input.orderId ?? null,
      recipient: input.to,
      template: input.template,
      subject: input.subject,
      status: "skipped",
      error: "RESEND_API_KEY is not configured",
    });
    return { sent: false };
  }

  const { data, error } = await resend.emails.send({
    from: env.emailFrom,
    to: [input.to],
    subject: input.subject,
    html: input.html,
    ...(input.attachments?.length ? { attachments: input.attachments } : {}),
  });

  await admin?.from("email_logs").insert({
    user_id: input.userId ?? null,
    order_id: input.orderId ?? null,
    recipient: input.to,
    template: input.template,
    subject: input.subject,
    status: error ? "failed" : "sent",
    provider_id: data?.id ?? null,
    error: error?.message ?? null,
  });

  return error ? { sent: false } : { sent: true, id: data?.id };
}

export function emailLayout(options: {
  preheader: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
  eventLine?: string;
}): string {
  const { preheader, heading, body, ctaLabel, ctaUrl, footnote, eventLine } = options;
  const meta = eventLine || "The tenth edition";
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:0;background:#080808;color:#F5F1F1;font-family:Arial,Helvetica,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#080808;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#111111;border:1px solid #2a1417;">
            <tr>
              <td style="padding:28px 32px 20px;border-bottom:1px solid #2a1417;">
                <div style="font-size:11px;letter-spacing:3px;color:#B00020;text-transform:uppercase;font-weight:bold;">ART FIESTA AT 10</div>
                <div style="font-size:10px;letter-spacing:2px;color:#888888;margin-top:6px;text-transform:uppercase;">${escapeHtml(meta)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:36px 32px 8px;">
                <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:34px;line-height:1.05;font-weight:normal;color:#F5F1F1;">${escapeHtml(heading)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px 8px;font-size:15px;line-height:1.7;color:#cfc6c6;">
                ${body}
                ${
                  ctaLabel && ctaUrl
                    ? `<div style="margin:30px 0 18px;"><a href="${ctaUrl}" style="display:inline-block;background:#B00020;color:#ffffff;text-decoration:none;padding:14px 26px;font-size:12px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;">${escapeHtml(ctaLabel)}</a></div>`
                    : ""
                }
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 34px;border-top:1px solid #2a1417;font-size:11px;line-height:1.7;color:#777272;">
                ${footnote ? `<p style="margin:0 0 12px;">${footnote}</p>` : ""}
                <p style="margin:0;">ART FIESTA AT 10 · NFCS Art Group. This email was sent because a ticket order was created with this address.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendOrderCreatedEmail(input: {
  to: string;
  name: string;
  userId: string;
  orderId: string;
  orderReference: string;
  totalKobo: number;
  plan: "full" | "installment";
  seatHoldMinutes: number;
  firstPaymentKobo: number;
  eventLine?: string;
}): Promise<void> {
  const { formatMoney } = await import("@/lib/money");
  const url = `${env.appUrl}/account/orders/${input.orderId}`;
  const body = `
    <p style="margin:0 0 16px;">Hello ${escapeHtml(input.name)},</p>
    <p style="margin:0 0 16px;">Your seats are being held. We have reserved <strong>${input.orderReference}</strong> for you.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;width:100%;font-size:13px;color:#cfc6c6;">
      <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Order</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${input.orderReference}</td></tr>
      <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Tickets</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(input.totalKobo)}</td></tr>
      <tr><td style="padding:8px 0;">Plan</td><td align="right" style="padding:8px 0;color:#F5F1F1;">${input.plan === "full" ? "Paid in full" : `Installments · ${formatMoney(input.firstPaymentKobo)} deposit`}</td></tr>
    </table>
    <p style="margin:0 0 16px;">${input.plan === "full" ? `Complete payment within ${input.seatHoldMinutes} minutes to confirm your seats.` : `Pay the deposit within ${input.seatHoldMinutes} minutes to activate your plan and hold your seats.`}</p>
    <p style="margin:0;">Your admission tickets are only issued once the order is fully paid. You can track every payment from your account.</p>`;
  await sendEmail({
    to: input.to,
    subject: `Seats held — ${input.orderReference}`,
    html: emailLayout({
      preheader: "Your ART FIESTA AT 10 seats are being held.",
      heading: "Your seats are held.",
      body,
      ctaLabel: "Open my order",
      ctaUrl: url,
      footnote: "A partial payment does not admit you. Your provisional receipt is always available in your account.",
      eventLine: input.eventLine,
    }),
    template: "order-created",
    userId: input.userId,
    orderId: input.orderId,
  });
}

export async function sendInstallmentReminderEmail(input: {
  to: string;
  name: string;
  userId: string;
  orderId: string;
  orderReference: string;
  amountKobo: number;
  dueDate: string;
  overdue: boolean;
}): Promise<void> {
  const { formatMoney } = await import("@/lib/money");
  const { formatDueDate } = await import("@/lib/dates");
  const url = `${env.appUrl}/account/orders/${input.orderId}`;
  const body = `
    <p style="margin:0 0 16px;">Hello ${escapeHtml(input.name)},</p>
    <p style="margin:0 0 16px;">${
      input.overdue
        ? "One installment on your ART FIESTA AT 10 plan is now past its due date."
        : "A scheduled installment on your ART FIESTA AT 10 plan is coming up."
    }</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0;width:100%;font-size:13px;color:#cfc6c6;">
      <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Order</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${input.orderReference}</td></tr>
      <tr><td style="padding:8px 0;border-bottom:1px solid #241416;">Amount</td><td align="right" style="padding:8px 0;border-bottom:1px solid #241416;color:#F5F1F1;">${formatMoney(input.amountKobo)}</td></tr>
      <tr><td style="padding:8px 0;">Due</td><td align="right" style="padding:8px 0;color:#F5F1F1;">${formatDueDate(input.dueDate)}</td></tr>
    </table>
    <p style="margin:0;">Your seats remain reserved while your plan is current. Tickets are issued only after the balance is cleared.</p>`;
  await sendEmail({
    to: input.to,
    subject: `${input.overdue ? "Installment overdue" : "Installment reminder"} — ${input.orderReference}`,
    html: emailLayout({
      preheader: `A payment is due on order ${input.orderReference}.`,
      heading: input.overdue ? "Your plan needs attention." : "A payment is coming up.",
      body,
      ctaLabel: "Pay my balance",
      ctaUrl: url,
      footnote: "If you have already paid, you can ignore this message. Bank transfers can take a moment to appear.",
    }),
    template: "installment-reminder",
    userId: input.userId,
    orderId: input.orderId,
  });
}
