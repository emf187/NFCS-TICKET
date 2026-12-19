import "server-only";

import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { ticketQrPng } from "@/lib/qr";
import { formatEventDate, formatEventDay } from "@/lib/dates";
import { addressLabel, locationLabel } from "@/lib/event-display";
import type { EventRecord, ShopPassView, TicketPass } from "@/lib/types";

const INK = rgb(0.031, 0.031, 0.031);
const BLOOD = rgb(0.69, 0, 0.125);
const BONE = rgb(0.961, 0.945, 0.945);
const ASH = rgb(0.533, 0.533, 0.533);
const WHITE = rgb(1, 1, 1);

function fit(font: PDFFont, text: string, maxWidth: number, size: number): string {
  let value = text;
  while (value.length > 3 && font.widthOfTextAtSize(value, size) > maxWidth) {
    value = `${value.slice(0, -2)}…`;
  }
  return value;
}

interface PassPdfInput {
  event: EventRecord;
  attendeeName: string;
  ticketCode: string;
  category: string;
  admissionLabel: string;
  admissionValue: string;
  referenceLabel: string;
  referenceValue: string;
}

async function renderPassPdf(input: PassPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const width = page.getWidth();
  const height = page.getHeight();

  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const serifItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);

  page.drawRectangle({ x: 0, y: 0, width, height, color: BONE });
  page.drawRectangle({ x: 0, y: height - 250, width, height: 250, color: INK });
  page.drawRectangle({ x: 0, y: height - 250, width: 8, height: 250, color: BLOOD });

  page.drawText("ART FIESTA AT 10", {
    x: 48,
    y: height - 82,
    size: 24,
    font: bold,
    color: WHITE,
  });
  page.drawText(
    `${formatEventDay(input.event.event_date, input.event.timezone)} · ${locationLabel(input.event)}`.toUpperCase(),
    {
      x: 48,
      y: height - 104,
      size: 8,
      font: sans,
      color: rgb(0.72, 0.69, 0.69),
    },
  );

  page.drawText("ADMISSION PASS", {
    x: 48,
    y: height - 160,
    size: 34,
    font: serif,
    color: WHITE,
  });
  page.drawText("THE MAIN PLAY · OFUGAGA", {
    x: 48,
    y: height - 184,
    size: 9,
    font: sans,
    color: BLOOD,
  });

  page.drawText(fit(bold, input.attendeeName.toUpperCase(), 380, 17), {
    x: 48,
    y: height - 226,
    size: 17,
    font: bold,
    color: WHITE,
  });

  let cursor = height - 300;
  const row = (label: string, value: string, valueSize = 15) => {
    page.drawText(label.toUpperCase(), {
      x: 48,
      y: cursor,
      size: 7,
      font: bold,
      color: ASH,
    });
    page.drawText(fit(bold, value, 330, valueSize), {
      x: 48,
      y: cursor - 22,
      size: valueSize,
      font: bold,
      color: INK,
    });
    page.drawLine({
      start: { x: 48, y: cursor - 36 },
      end: { x: width - 48, y: cursor - 36 },
      thickness: 0.5,
      color: rgb(0.84, 0.8, 0.8),
    });
    cursor -= 62;
  };

  row("Attendee", input.attendeeName);
  row(input.admissionLabel, input.admissionValue);
  row("Category", input.category);
  row(input.referenceLabel, input.referenceValue, 12);

  // Details panel
  const panelY = 190;
  page.drawRectangle({
    x: 48,
    y: panelY,
    width: width - 96,
    height: 112,
    color: WHITE,
    borderColor: rgb(0.87, 0.84, 0.84),
    borderWidth: 0.7,
  });
  page.drawText("DATE & TIME", {
    x: 68,
    y: panelY + 86,
    size: 7,
    font: bold,
    color: ASH,
  });
  page.drawText(fit(sans, formatEventDate(input.event.event_date), 300, 11), {
    x: 68,
    y: panelY + 68,
    size: 11,
    font: sans,
    color: INK,
  });
  page.drawText("VENUE", {
    x: 68,
    y: panelY + 42,
    size: 7,
    font: bold,
    color: ASH,
  });
  page.drawText(
    fit(sans, [input.event.venue, input.event.city].filter(Boolean).join(", "), 320, 11),
    {
      x: 68,
      y: panelY + 24,
      size: 11,
      font: sans,
      color: INK,
    },
  );

  // QR panel
  const qr = await doc.embedPng(await ticketQrPng(input.ticketCode));
  const qrSize = 150;
  page.drawRectangle({
    x: width - 48 - qrSize - 14,
    y: 218,
    width: qrSize + 28,
    height: qrSize + 66,
    color: WHITE,
    borderColor: rgb(0.87, 0.84, 0.84),
    borderWidth: 0.7,
  });
  page.drawImage(qr, {
    x: width - 48 - qrSize - 0,
    y: 260,
    width: qrSize,
    height: qrSize,
  });
  page.drawText("SCAN AT THE DOOR", {
    x: width - 48 - qrSize - 14 + 14,
    y: 240,
    size: 6.5,
    font: bold,
    color: ASH,
  });
  page.drawText(input.ticketCode, {
    x: width - 48 - qrSize - 14 + 14,
    y: 226,
    size: 8,
    font: bold,
    color: INK,
  });

  page.drawText(
    "One admission. Pass is personal and non-transferable. A scanned pass cannot be reused.",
    { x: 48, y: 108, size: 8, font: serifItalic, color: ASH },
  );
  page.drawText(
    `${input.event.name} · ${addressLabel(input.event)} · Support: see the website`,
    { x: 48, y: 92, size: 7, font: sans, color: ASH },
  );
  page.drawText("ART FIESTA AT 10", {
    x: 48,
    y: 48,
    size: 9,
    font: bold,
    color: BLOOD,
  });
  page.drawText("NFCS ART GROUP", {
    x: width - 110,
    y: 48,
    size: 7,
    font: sans,
    color: ASH,
  });

  return doc.save();
}

export async function buildTicketPdf(pass: TicketPass): Promise<Uint8Array> {
  return renderPassPdf({
    event: pass.event,
    attendeeName: pass.attendee.full_name,
    ticketCode: pass.ticket.ticket_code,
    category: pass.ticketType.name,
    admissionLabel: "Seat",
    admissionValue: `Seat ${pass.seatNumber}`,
    referenceLabel: "Order",
    referenceValue: pass.order.reference,
  });
}

/** Printable pass for a verified Paystack payment-window claim (no numbered seat). */
export async function buildShopPassPdf(view: ShopPassView): Promise<Uint8Array> {
  return renderPassPdf({
    event: view.event,
    attendeeName: view.pass.attendee_name,
    ticketCode: view.pass.ticket_code,
    category: view.pass.category_label,
    admissionLabel: "Admission",
    admissionValue: "Open seating · one scan",
    referenceLabel: "Reference",
    referenceValue: view.claim.reference,
  });
}
