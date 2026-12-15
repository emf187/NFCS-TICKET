import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { env, isPaystackConfigured } from "@/lib/env";
import { AppError, ConfigurationError } from "@/lib/errors";

const BASE = "https://api.paystack.co";

export interface PaystackInitializeResult {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export interface PaystackTransaction {
  id: number;
  status: string;
  reference: string;
  amount: number;
  currency: string;
  channel?: string;
  paid_at?: string;
  gateway_response?: string;
  customer?: { email?: string };
  authorization?: { card_type?: string; bank?: string; brand?: string };
  metadata?: Record<string, unknown>;
}

function headers(): Record<string, string> {
  return {
    Authorization: `Bearer ${env.paystackSecret}`,
    "Content-Type": "application/json",
  };
}

async function paystackFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!isPaystackConfigured) {
    throw new ConfigurationError(
      "Payments are not configured yet. Add PAYSTACK_SECRET_KEY to the environment.",
    );
  }
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { ...headers(), ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as
    | { status?: boolean; message?: string; data?: T }
    | null;

  if (!response.ok || !payload?.status) {
    throw new AppError(payload?.message || "Paystack did not accept the request.", {
      code: "PAYSTACK_ERROR",
      status: 502,
    });
  }
  return payload.data as T;
}

export async function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  channels?: string[];
  metadata?: Record<string, unknown>;
}): Promise<PaystackInitializeResult> {
  if (!Number.isInteger(input.amountKobo) || input.amountKobo <= 0) {
    throw new AppError("Invalid payment amount.");
  }
  return paystackFetch<PaystackInitializeResult>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      ...(input.channels ? { channels: input.channels } : {}),
      metadata: input.metadata ?? {},
    }),
  });
}

export async function verifyTransaction(reference: string): Promise<PaystackTransaction> {
  return paystackFetch<PaystackTransaction>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}

export async function refundTransaction(input: {
  transaction: string | number;
  amountKobo?: number;
  customerNote?: string;
}): Promise<{ id: number; status: string; amount: number }> {
  return paystackFetch("/refund", {
    method: "POST",
    body: JSON.stringify({
      transaction: input.transaction,
      ...(input.amountKobo ? { amount: input.amountKobo } : {}),
      ...(input.customerNote ? { customer_note: input.customerNote } : {}),
    }),
  });
}

/**
 * Paystack signs the raw webhook body with HMAC-SHA512 using the secret key.
 * We compare in constant time and never trust the parsed body before this.
 */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature || !isPaystackConfigured) return false;
  const secret = env.paystackWebhookSecret || env.paystackSecret;
  const digest = createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");
  const expected = Buffer.from(digest, "utf8");
  const received = Buffer.from(signature, "utf8");
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}
