import "server-only";

import QRCode from "qrcode";

export async function ticketQrDataUrl(ticketCode: string): Promise<string> {
  return QRCode.toDataURL(ticketCode, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 520,
    color: { dark: "#080808", light: "#ffffff" },
  });
}

export async function ticketQrPng(ticketCode: string): Promise<Buffer> {
  return QRCode.toBuffer(ticketCode, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 640,
    color: { dark: "#080808", light: "#ffffff" },
  });
}
