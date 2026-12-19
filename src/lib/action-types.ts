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

export type ClaimShopPassResult =
  | { ok: true; status: "issued"; passUrl: string; ticketCode: string }
  | { ok: true; status: "pending"; reference: string; message: string }
  | { ok: false; error: string };

export type ShopClaimAdminResult =
  | { ok: true; message: string; passUrl?: string; ticketCode?: string }
  | { ok: false; error: string };
