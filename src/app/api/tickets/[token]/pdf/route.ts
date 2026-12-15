import { NextResponse, type NextRequest } from "next/server";
import { getPublicTicketByToken } from "@/lib/orders";
import { buildTicketPdf } from "@/lib/ticket-pdf";
import { checkRateLimit, requestIp } from "@/lib/rate-limit";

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

  const allowed = await checkRateLimit(`pdf:${requestIp(request.headers)}`, 30, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const pass = await getPublicTicketByToken(token);
  if (!pass || !["issued", "checked_in"].includes(pass.ticket.status)) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const pdf = await buildTicketPdf(pass);

  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="AF10-${pass.ticket.ticket_code}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
