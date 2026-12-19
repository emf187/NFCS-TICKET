import { NextResponse, type NextRequest } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { checkRateLimit, requestIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkInSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to scan." }, { status: 401 });
  }
  if (!["staff", "admin"].includes(session.profile.role)) {
    return NextResponse.json({ error: "Scanner access required." }, { status: 403 });
  }

  const allowed = await checkRateLimit(`scan:${session.user.id}:${requestIp(request.headers)}`, 60, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many scans. Pause for a moment." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = checkInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid ticket code." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Ticketing is not configured." }, { status: 503 });
  }

  const force = parsed.data.force && session.profile.role === "admin";

  const { data, error } = await admin.rpc("check_in_ticket", {
    p_code: parsed.data.code,
    p_staff_id: session.user.id,
    p_force: force,
  });

  if (error) {
    return NextResponse.json({ error: "Could not check in this ticket." }, { status: 500 });
  }

  let result: unknown = data;
  const primary = data as { result?: string } | null;
  if (primary?.result === "invalid") {
    // Payment-window passes live in shop_passes. Older databases without
    // migration 0006 simply return the original invalid result.
    const shop = await admin.rpc("check_in_shop_pass", {
      p_code: parsed.data.code,
      p_staff_id: session.user.id,
      p_force: force,
    });
    if (!shop.error && shop.data) result = shop.data;
  }

  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
