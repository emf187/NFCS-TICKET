import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, requestIp } from "@/lib/rate-limit";
import { getShopPassByToken } from "@/lib/shop-passes";
import { buildShopPassPdf } from "@/lib/ticket-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const allowed = await checkRateLimit(`pass-pdf:${requestIp(request.headers)}`, 30, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const view = await getShopPassByToken(token);
  if (!view || !["issued", "checked_in"].includes(view.pass.status)) {
    return NextResponse.json({ error: "Pass not found" }, { status: 404 });
  }

  const pdf = await buildShopPassPdf(view);

  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="AF10-${view.pass.ticket_code}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
