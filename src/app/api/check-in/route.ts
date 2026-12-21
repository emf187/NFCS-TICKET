import { NextResponse, type NextRequest } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { checkRateLimit, requestIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkInSchema } from "@/lib/validation";
import type { DoorStats } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

async function loadDoorStats(admin: Admin): Promise<DoorStats | null> {
  const { data, error } = await admin.rpc("event_door_stats", { p_event_id: null });
  if (error || !data) return null;
  return data as DoorStats;
}

export async function GET() {
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to scan." }, { status: 401 });
  }
  if (!["staff", "admin"].includes(session.profile.role)) {
    return NextResponse.json({ error: "Scanner access required." }, { status: 403 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Ticketing is not configured." }, { status: 503 });
  }

  const stats = await loadDoorStats(admin);
  if (!stats) {
    return NextResponse.json({ error: "Could not load the live door count." }, { status: 500 });
  }
  return NextResponse.json({ stats }, { headers: { "Cache-Control": "no-store" } });
}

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

  // The scan has been committed; return the fresh house count with it so the
  // scanner's "seats left" figure updates in the same round trip.
  const stats = await loadDoorStats(admin);
  const payload =
    typeof result === "object" && result !== null
      ? { ...(result as Record<string, unknown>), stats }
      : { result, stats };

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
