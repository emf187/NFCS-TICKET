export type CheckoutActionResult =
  | {
      ok: true;
      orderId: string;
      orderReference: string;
      authorizationUrl: string | null;
      warning?: string;
    }
  | { ok: false; error: string };

export type PaymentActionResult =
  | { ok: true; authorizationUrl: string; reference: string }
  | { ok: false; error: string };

export type SimpleActionResult = { ok: true; message?: string } | { ok: false; error: string };
