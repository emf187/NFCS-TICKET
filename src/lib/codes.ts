import { randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomToken(length = 10): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return out;
}

export function generateOrderReference(): string {
  return `AF10-${randomToken(8)}`;
}

export function generatePaymentReference(): string {
  return `AF10-PAY-${randomToken(12)}`;
}

export function generateManualReference(): string {
  return `AF10-MAN-${randomToken(10)}`;
}

export function normaliseTicketCode(input: string): string {
  const trimmed = input.trim();
  try {
    const url = new URL(trimmed);
    const code = url.searchParams.get("code");
    if (code) return code.trim().toUpperCase();
  } catch {
    // not a URL
  }
  return trimmed.toUpperCase();
}
