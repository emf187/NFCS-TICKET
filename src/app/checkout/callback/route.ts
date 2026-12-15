import { NextResponse, type NextRequest } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { verifyAndApplyPayment } from "@/lib/orders";
import { sendPostPaymentEmails } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Paystack return URL. The browser lands here after checkout. Nothing from the
 * query string is trusted: the reference is verified with Paystack server-side,
 * matched to our own payment row and owner, then applied transactionally.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const reference = searchParams.get("reference") ?? searchParams.get("trxref") ?? "";
  const session = await getAuthSession().catch(() => null);

  if (!reference) {
    return NextResponse.redirect(`${origin}/account?payment=missing`);
  }
  if (!session) {
    return NextResponse.redirect(
      `${origin}/login?next=${encodeURIComponent(`/checkout/callback?reference=${reference}`)}`,
    );
  }

  try {
    const outcome = await verifyAndApplyPayment(reference, session.user.id);
    const destination = outcome.orderId ? `/account/orders/${outcome.orderId}` : "/account";

    if (outcome.status === "applied" || outcome.status === "already_applied") {
      try {
        await sendPostPaymentEmails(reference);
      } catch {
        // Emails are best-effort; the payment and tickets are already saved.
      }
    }

    if (outcome.status === "failed") {
      return NextResponse.redirect(`${origin}${destination}?payment=failed`);
    }
    if (outcome.status === "pending") {
      return NextResponse.redirect(`${origin}${destination}?payment=pending`);
    }
    return NextResponse.redirect(`${origin}${destination}?payment=success`);
  } catch {
    return NextResponse.redirect(`${origin}/account?payment=attention`);
  }
}
