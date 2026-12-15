# Paystack setup

The platform uses Paystack’s hosted checkout (card and bank transfer) and verifies every payment server-side. The browser never supplies a trusted amount.

## 1. Test keys

In the Paystack dashboard, copy the **Test secret key** and **Test public key** into `.env.local`:

```env
PAYSTACK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_test_...
```

Use test keys until the acceptance checklist passes end to end.

## 2. Callback URL

Set the callback the app sends when it initialises a transaction. No dashboard callback is required, because the app passes `callback_url` explicitly as:

```text
${NEXT_PUBLIC_APP_URL}/checkout/callback
```

The callback route calls `verifyAndApplyPayment(reference)` again. A browser redirect alone never marks an order paid.

## 3. Webhook

In Paystack → **Settings → API Keys & Webhooks**, set the webhook URL to:

```text
https://your-domain.com/api/paystack/webhook
```

Use your production domain, not `localhost`, for the deployed site. During local testing use a tunnel such as ngrok or Cloudflare Tunnel.

The webhook:

1. Reads the raw request body and verifies `x-paystack-signature` as HMAC-SHA512 using the secret key (`PAYSTACK_WEBHOOK_SECRET` if set, otherwise `PAYSTACK_SECRET_KEY`).
2. Stores the event in `webhook_events` with a unique `(provider, event_id)` key, so retries cannot double-apply.
3. Ignores everything except `charge.success`.
4. Re-fetches the transaction from Paystack. The webhook body’s amount is never trusted.
5. Applies the amount through the `apply_payment` RPC, which checks that the reference belongs to the order, that the amount does not exceed the outstanding balance, and that the payment has not already been applied.
6. Sends receipts and, when fully paid, issues admission passes and sends pass emails.
7. Returns non-2xx on failure so Paystack retries.

Both the webhook and the browser callback can race. This is safe: payment application is idempotent and email sending is guarded by `email_logs`.

## 4. Amounts

- The server reads `ticket_types.price_kobo` and computes `quantity × price`.
- `create_ticket_order` recomputes the total inside Postgres before creating the order.
- The Paystack initialisation uses that server-side value.
- Verification compares the verified Paystack amount with the stored payment amount in kobo.
- A short or over-payment is rejected. Never “top up” by editing the browser payload.

## 5. Installments

- Full payment: one Paystack transaction for the full order total.
- Installment plan: a deposit followed by scheduled payments.
- No ticket is issued until `amount_paid_kobo` equals `total_amount_kobo`.
- Partial payers receive a provisional receipt and a plan, not an admission pass.
- The next amount is always computed from the database schedule, never from the client.

## 6. Refunds

Admin refunds use the Paystack refund API where configured. The app records the refund reference and amount, and moves the order/ticket state accordingly. Always confirm the refund in the Paystack dashboard as well; provider settlement times are outside the app’s control.

## 7. Go-live checks

- Switch to live keys.
- Set the live webhook URL.
- Complete one live card payment and one bank-transfer payment of a small amount if possible.
- Confirm the webhook appears as `processed` in `webhook_events`.
- Confirm the order is `paid` only after Paystack verification.
- Confirm the pass QR opens `/tickets/<token>` and the PDF downloads.
- Disable test mode before announcing the box office.
